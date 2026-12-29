package main

import (
	"encoding/json"
	"net/http/httptest"
	"strings"
	"testing"
)

func TestServiceIdentity(t *testing.T) {
	for _, row := range []struct {
		id         string
		code       int
		body, want string
	}{
		{"connect", 200, `{"ok":true,"service":"tgg-connect","owner":"TGG","auth_required":true}`, "auth-boundary"},
		{"connect", 200, `{"ok":true}`, "unavailable"},
		{"skydrive", 200, `<title>TGG SkyDrive</title><meta name="tgg-app" content="skydrive">`, "app-shell"},
		{"skydrive", 200, `<title>TGG SkyDrive</title>`, "unavailable"},
		{"skydrive", 302, `<title>TGG SkyDrive</title><meta name="tgg-app" content="skydrive">`, "unavailable"},
		{"astro", 403, `{"error":"Missing or invalid TGG local API token. Reload the TGG Studio window.","version":"1.5.0"}`, "auth-boundary"},
		{"native-chatgpt", 200, `{"signature":"TGG_CHATGPT_LOCAL","version":"1.8.3","mode":"local-only","storage":"synthetic-private-field"}`, "app-shell"},
		{"native-chatgpt", 200, `{"signature":"TGG_CHATGPT_LOCAL","version":"wrong","mode":"local-only"}`, "unavailable"},
		{"native-chatgpt", 200, `{"signature":"TGG_CHATGPT_LOCAL","version":"1.8.3","mode":"cloud"}`, "unavailable"},
		{"video-studio", 200, `{"app":"tgg-video-studio","mode":"local-static"}`, "app-shell"},
		{"video-studio", 200, `{"app":"wrong","mode":"local-static"}`, "unavailable"},
		{"video-studio", 302, `{"app":"tgg-video-studio","mode":"local-static"}`, "unavailable"},
		{"astro", 200, `{"ok":true}`, "unavailable"},
		{"astro", 403, `{"error":"Forbidden","version":"1.5.0"}`, "unavailable"},
		{"astro", 403, strings.Repeat("a", 65537), "unavailable"},
	} {
		if got := serviceIdentity(row.id, row.code, []byte(row.body)); got != row.want {
			t.Fatalf("%s: got %s want %s", row.id, got, row.want)
		}
	}
	if got := checkService(localService{"unknown", "http://127.0.0.1:42/"}); got != "unavailable" {
		t.Fatal("unknown service accepted")
	}
}

func TestServiceStatusOperatorBoundary(t *testing.T) {
	calls := make(chan string, 10)
	handler := serviceStatusHandler(func(s localService) string { calls <- s.id; return "unavailable" })
	for _, row := range []struct {
		method, url, site, origin, ref, header string
		want                                   int
	}{
		{"GET", serviceStatusPath, "same-origin", "", "http://127.0.0.1:3002/", "manual", 200},
		{"GET", serviceStatusPath, "same-origin", "http://127.0.0.1:3002", "http://127.0.0.1:3002/", "manual", 200},
		{"GET", serviceStatusPath, "cross-site", "https://example.net", "https://example.net/", "manual", 403},
		{"GET", serviceStatusPath, "same-site", "http://127.0.0.1:4000", "http://127.0.0.1:4000/", "manual", 403},
		{"GET", serviceStatusPath, "same-origin", "", "http://127.0.0.1:3002/", "", 403},
		{"GET", serviceStatusPath + "?url=http://example.net", "same-origin", "", "http://127.0.0.1:3002/", "manual", 403},
		{"POST", serviceStatusPath, "same-origin", "", "http://127.0.0.1:3002/", "manual", 403},
		{"OPTIONS", serviceStatusPath, "cross-site", "https://example.net", "https://example.net/", "manual", 403},
	} {
		r := httptest.NewRequest(row.method, row.url, nil)
		r.Host = "127.0.0.1:3002"
		r.Header.Set("Sec-Fetch-Site", row.site)
		r.Header.Set("Origin", row.origin)
		r.Header.Set("Referer", row.ref)
		r.Header.Set("X-TGG-Local-Status", row.header)
		response := httptest.NewRecorder()
		handler(response, r)
		if response.Code != row.want {
			t.Fatalf("%s: got %d want %d", row.url, response.Code, row.want)
		}
		if response.Header().Get("Access-Control-Allow-Origin") != "" {
			t.Fatal("CORS grant")
		}
		if row.want == 200 {
			var report serviceReport
			if json.Unmarshal(response.Body.Bytes(), &report) != nil || len(report.Services) != 5 || report.Schema != "tgg.local-service-status.v1" {
				t.Fatal("bad receipt")
			}
		}
	}
	if len(calls) != 10 {
		t.Fatal("unexpected status checks")
	}
}
