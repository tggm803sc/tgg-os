package main

import (
	"encoding/json"
	"errors"
	"io"
	"net"
	"net/http"
	"regexp"
	"sync"
	"time"
)

const serviceStatusPath = "/_tgg/local-service-status"

type localService struct{ id, url string }

var localServices = []localService{
	{"connect", "http://127.0.0.1:10050/health"},
	{"skydrive", "http://127.0.0.1:10052/skydrive/"},
	{"astro", "http://127.0.0.1:42072/api/health/"},
	{"video-studio", "http://127.0.0.1:42173/health"},
	{"native-chatgpt", "http://127.0.0.1:8767/api/health"},
}

type serviceResult struct {
	ID     string `json:"id"`
	Status string `json:"status"`
}
type serviceReport struct {
	Schema    string          `json:"schema"`
	CheckedAt string          `json:"checkedAt"`
	Services  []serviceResult `json:"services"`
}

var skyTitle = regexp.MustCompile(`(?i)<title>\s*TGG SkyDrive\s*</title>`)
var skyMarker = regexp.MustCompile(`(?i)<meta\s+name="tgg-app"\s+content="skydrive"\s*/?\s*>`)

func serviceIdentity(id string, status int, body []byte) string {
	if len(body) > 65536 {
		return "unavailable"
	}
	switch id {
	case "connect":
		var h struct {
			OK      bool   `json:"ok"`
			Service string `json:"service"`
			Owner   string `json:"owner"`
			Auth    bool   `json:"auth_required"`
		}
		if status == 200 && json.Unmarshal(body, &h) == nil && h.OK && h.Service == "tgg-connect" && h.Owner == "TGG" && h.Auth {
			return "auth-boundary"
		}
	case "skydrive":
		if status == 200 && skyTitle.Match(body) && skyMarker.Match(body) {
			return "app-shell"
		}
	case "native-chatgpt":
		// Ignore any metadata beyond these identity fields, including storage.
		var h struct {
			Signature string `json:"signature"`
			Version   string `json:"version"`
			Mode      string `json:"mode"`
		}
		if status == 200 && json.Unmarshal(body, &h) == nil && h.Signature == "TGG_CHATGPT_LOCAL" && h.Version == "1.8.3" && h.Mode == "local-only" {
			return "app-shell"
		}
	case "video-studio":
		var h struct {
			App  string `json:"app"`
			Mode string `json:"mode"`
		}
		if status == 200 && json.Unmarshal(body, &h) == nil && h.App == "tgg-video-studio" && h.Mode == "local-static" {
			return "app-shell"
		}
	case "astro":
		// Never request the HTML entry: it embeds the per-launch capability.
		// An exact existing security middleware denial identifies its boundary,
		// not successful authentication or local model availability.
		var h struct {
			Error   string `json:"error"`
			Version string `json:"version"`
		}
		if status == 403 && json.Unmarshal(body, &h) == nil && h.Error == "Missing or invalid TGG local API token. Reload the TGG Studio window." && h.Version == "1.5.0" {
			return "auth-boundary"
		}
	}
	return "unavailable"
}
func checkService(service localService) string {
	allowed := false
	for _, known := range localServices {
		if known == service {
			allowed = true
		}
	}
	if !allowed {
		return "unavailable"
	}
	transport := &http.Transport{Proxy: nil, DialContext: (&net.Dialer{Timeout: 500 * time.Millisecond}).DialContext, DisableKeepAlives: true}
	defer transport.CloseIdleConnections()
	client := http.Client{Transport: transport, Timeout: 1800 * time.Millisecond, CheckRedirect: func(*http.Request, []*http.Request) error { return errors.New("redirect refused") }}
	request, err := http.NewRequest(http.MethodGet, service.url, nil)
	if err != nil {
		return "unavailable"
	}
	request.Header.Set("Accept", "application/json, text/html")
	request.Header.Set("Cache-Control", "no-store")
	reply, err := client.Do(request)
	if err != nil {
		return "unavailable"
	}
	defer reply.Body.Close()
	body, err := io.ReadAll(io.LimitReader(reply.Body, 65537))
	if err != nil {
		return "unavailable"
	}
	return serviceIdentity(service.id, reply.StatusCode, body)
}
func snapshotServices(check func(localService) string) serviceReport {
	r := serviceReport{"tgg.local-service-status.v1", time.Now().UTC().Format("2006-01-02T15:04:05.000Z"), make([]serviceResult, len(localServices))}
	var wg sync.WaitGroup
	for i, service := range localServices {
		wg.Add(1)
		go func(i int, s localService) { defer wg.Done(); r.Services[i] = serviceResult{s.id, check(s)} }(i, service)
	}
	wg.Wait()
	return r
}
func serviceStatusHandler(check func(localService) string) http.HandlerFunc {
	// A same-origin user action only, no CORS, no URL parameters, no cookies.
	// Single request in flight limits repeated polling from local clients.
	running := make(chan struct{}, 1)
	return func(w http.ResponseWriter, r *http.Request) {
		if r.Method != http.MethodGet || r.URL.RawQuery != "" || r.Header.Get("X-TGG-Local-Status") != "manual" || r.Header.Get("Sec-Fetch-Site") != "same-origin" || r.Header.Get("Origin") != "" && r.Header.Get("Origin") != "http://"+r.Host {
			http.Error(w, "local operator status only", http.StatusForbidden)
			return
		}
		select {
		case running <- struct{}{}:
			defer func() { <-running }()
		default:
			http.Error(w, "status check already running", http.StatusTooManyRequests)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(snapshotServices(check))
	}
}
