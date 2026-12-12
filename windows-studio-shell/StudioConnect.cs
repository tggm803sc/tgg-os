using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using System.Windows.Forms;

internal static class StudioConnect {
    static readonly string[] Products = {"TGG AI Studio v1.5", "TGG AI Ultra", "TGG AI Workspace", "Magic Master Core"};
    static readonly string[] LinkNames = {"TGG OS Home", "Gaming Studio Builder", "Play TGG World"};
    static readonly string[] Links = {
        "https://tggm803sc.github.io/tgg-os/",
        "https://tggm803sc.github.io/tggm/world/game-studio/index.html",
        "https://tggm803sc.github.io/tggm/world/world.html"
    };
    static readonly string[] Sync = {"OneDrive", "OneDriveConsumer", "OneDriveCommercial"};
    static readonly Regex Local = new Regex(@"^[A-Za-z]:\\[^\\]");
    static readonly Regex Model = new Regex(@"^[A-Za-z0-9][A-Za-z0-9_.:/-]{0,95}$");

    internal sealed class Pick {
        internal string Path;
        internal bool Folder;
    }

    internal static string CheckPath(string path, bool folder) {
        if (path == null || !Local.IsMatch(path) || path.Skip(2).Any(c => c == ':' || c < 32))
            throw new InvalidOperationException("Choose a normal fixed local drive path, not a network or device path.");
        string full = Path.GetFullPath(path);
        string root = Path.GetPathRoot(full);
        if (new DriveInfo(root).DriveType != DriveType.Fixed)
            throw new InvalidOperationException("Choose a fixed local drive.");
        foreach (string key in Sync) {
            string sync = Environment.GetEnvironmentVariable(key);
            if (String.IsNullOrWhiteSpace(sync)) continue;
            sync = sync.TrimEnd('\\');
            if (full.Equals(sync, StringComparison.OrdinalIgnoreCase) ||
                full.StartsWith(sync + "\\", StringComparison.OrdinalIgnoreCase))
                throw new InvalidOperationException("Choose a local copy outside synced OneDrive folders.");
        }
        string part = root;
        foreach (string segment in full.Substring(root.Length).Split(new[]{'\\'}, StringSplitOptions.RemoveEmptyEntries)) {
            part = Path.Combine(part, segment);
            if ((File.GetAttributes(part) & FileAttributes.ReparsePoint) != 0)
                throw new InvalidOperationException("Links, network redirects, and cloud placeholders are not supported.");
        }
        if ((folder && !Directory.Exists(full)) || (!folder && (!File.Exists(full) ||
             !Path.GetExtension(full).Equals(".exe", StringComparison.OrdinalIgnoreCase))))
            throw new InvalidOperationException("Choose an actual EXE or a folder, not a shortcut or script.");
        return full;
    }

    static string Summary(Dictionary<string, Pick> picks, string[] models) {
        var rows = Products.Select(name => {
            Pick p; picks.TryGetValue(name, out p);
            string version = null;
            if (p != null && !p.Folder) {
                try {
                    string raw = FileVersionInfo.GetVersionInfo(CheckPath(p.Path, false)).FileVersion;
                    if (raw != null && Regex.IsMatch(raw, @"^\d{1,6}(\.\d{1,6}){0,4}$")) version = raw;
                } catch (Exception) { /* A replaced or unavailable executable has no reported version. */ }
            }
            return new {product=name, selection=(p == null ? "not selected" : p.Folder ? "local project folder" : "local application"), fileVersion=version};
        });
        var json = new JavaScriptSerializer();
        return "{\r\n  \"schema\": 1,\r\n  \"products\": [\r\n    " +
            String.Join(",\r\n    ", rows.Select(row => json.Serialize(row))) +
            "\r\n  ],\r\n  \"localOllamaModels\": " + json.Serialize(models) +
            ",\r\n  \"repositories\": [\"tggm803sc/tgg-os\", \"tggm803sc/tggm\"]\r\n}\r\n";
    }

    static string[] ReadModels() {
        var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:11434/api/tags");
        req.Proxy = null;
        req.UseDefaultCredentials = false;
        req.AllowAutoRedirect = false;
        req.Timeout = 3500;
        req.ReadWriteTimeout = 2000;
        using (var response = (HttpWebResponse)req.GetResponse()) {
            if (response.StatusCode != HttpStatusCode.OK) throw new InvalidOperationException("Local Ollama did not return a model list.");
            using (var reader = new StreamReader(response.GetResponseStream())) {
                char[] chars = new char[65537];
                int count = reader.ReadBlock(chars,0,chars.Length);
                if (count < 1 || count > 65536) throw new InvalidOperationException("Local Ollama returned an invalid list.");
                var serializer = new JavaScriptSerializer { MaxJsonLength=65536, RecursionLimit=12 };
                var data = serializer.Deserialize<TagResponse>(new string(chars,0,count));
                if (data == null || data.models == null) return new string[0];
                return data.models.Where(row => row != null && row.name != null && Model.IsMatch(row.name))
                    .Select(row => row.name).Distinct(StringComparer.Ordinal).OrderBy(x=>x,StringComparer.Ordinal).Take(80).ToArray();
            }
        }
    }

    public sealed class TagResponse { public Tag[] models {get; set;} }
    public sealed class Tag { public string name {get; set;} }

    static void ActionButton(FlowLayoutPanel panel, string title, Action action) {
        var button = new Button { Text=title, Width=155, Height=34 };
        button.Click += delegate {
            try { action(); }
            catch (Exception ex) { MessageBox.Show(ex.Message, "TGG Studio Connect",MessageBoxButtons.OK,MessageBoxIcon.Information); }
        };
        panel.Controls.Add(button);
    }

    static Form BuildForm(out TextBox preview) {
        var form = new Form { Text="TGG Studio Connect", Width=790, Height=620, MinimumSize=new Size(720,540),
            StartPosition=FormStartPosition.CenterScreen, Font=new Font("Segoe UI",10) };
        var body = new FlowLayoutPanel {Dock=DockStyle.Fill, Padding=new Padding(14),
            FlowDirection=FlowDirection.TopDown, WrapContents=false, AutoScroll=true };
        form.Controls.Add(body);
        Action<string> line = text => body.Controls.Add(new Label {Text=text, Width=676, Height=26, AutoEllipsis=true});
        Func<FlowLayoutPanel> row = () => {
            var r=new FlowLayoutPanel {Width=676, Height=41, WrapContents=false};
            body.Controls.Add(r); return r;
        };
        var picks=new Dictionary<string,Pick>();
        var models=new string[0];
        var summary=new TextBox {Multiline=true, ReadOnly=true, WordWrap=false, Width=673, Height=278, ScrollBars=ScrollBars.Both};
        preview=summary;
        Action refresh=()=> summary.Text=Summary(picks,models);
        var product=new ComboBox {Width=178, DropDownStyle=ComboBoxStyle.DropDownList};
        product.Items.AddRange(Products);
        product.SelectedIndex=0;

        line("Your existing tools, one local window. Nothing is installed or sent.");
        var web=row();
        for (int i=0;i<Links.Length;i++) {
            string url=Links[i];
            ActionButton(web,LinkNames[i],()=>Process.Start(new ProcessStartInfo(url) {UseShellExecute=true}));
        }
        line("Choose a trusted local EXE or a project folder. Selections are session-only.");
        var tools=row();
        tools.Controls.Add(product);
        ActionButton(tools,"Choose EXE",delegate {
            using (var file=new OpenFileDialog {Filter="Local applications (*.exe)|*.exe", CheckFileExists=true, RestoreDirectory=true}) {
                if (file.ShowDialog(form)==DialogResult.OK) {
                    picks[(string)product.SelectedItem]=new Pick {Path=CheckPath(file.FileName,false), Folder=false};
                    refresh();
                }
            }
        });
        ActionButton(tools,"Choose folder",delegate {
            using (var picker=new FolderBrowserDialog {ShowNewFolderButton=false}) {
                if (picker.ShowDialog(form)==DialogResult.OK) {
                    picks[(string)product.SelectedItem]=new Pick {Path=CheckPath(picker.SelectedPath,true), Folder=true};
                    refresh();
                }
            }
        });
        ActionButton(tools,"Open selected item",delegate {
            Pick p;
            if (!picks.TryGetValue((string)product.SelectedItem,out p))
                throw new InvalidOperationException("Choose an application or project folder first.");
            string path=CheckPath(p.Path,p.Folder);
            if (!p.Folder && MessageBox.Show(form,"Run this local EXE?\r\n"+path,"Confirm local app",
                MessageBoxButtons.YesNo,MessageBoxIcon.Question,MessageBoxDefaultButton.Button2)!=DialogResult.Yes) return;
            var info=new ProcessStartInfo(path) {UseShellExecute=p.Folder};
            if (!p.Folder) info.WorkingDirectory=Path.GetDirectoryName(path);
            Process.Start(info);
        });
        line("Review before saving: no paths, passwords, prompts, source or game saves.");
        body.Controls.Add(summary);
        var actions=row();
        ActionButton(actions,"List local models",()=>{models=ReadModels();refresh();});
        ActionButton(actions,"Save preview as JSON",delegate {
            using (var dialog=new SaveFileDialog {Filter="JSON (*.json)|*.json", FileName="TGG-Studio-Inventory.json",
                OverwritePrompt=true, RestoreDirectory=true}) {
                if (dialog.ShowDialog(form)==DialogResult.OK) File.WriteAllText(dialog.FileName,summary.Text,new UTF8Encoding(false));
            }
        });
        refresh();
        return form;
    }

    static bool Rejected(string p,bool folder) {
        try { CheckPath(p,folder); return false; } catch (Exception) { return true; }
    }

    [STAThread]
    public static int Main(string[] args) {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        if (args.Length==1 && args[0]=="--self-test") {
            try {
                if (!Rejected(@"\\example.invalid\share\tool.exe",false) ||
                    !Rejected(Path.Combine(Application.StartupPath,"README.md"),false) ||
                    !Directory.Exists(CheckPath(Application.StartupPath,true))) return 2;
                TextBox snapshot;
                using (var form=BuildForm(out snapshot)) {
                    var state=new JavaScriptSerializer().DeserializeObject(snapshot.Text) as Dictionary<string,object>;
                    var products=state["products"] as object[];
                    if (form.Controls.Count!=1 || products.Length!=4 || !snapshot.Text.Contains("TGG AI Ultra") ||
                        snapshot.Text.Contains(Application.StartupPath.Replace("\\","\\\\"))) return 3;
                }
                return 0;
            } catch (Exception) { return 4; }
        }
        if (args.Length!=0) return 5;
        try {
            TextBox snapshot;
            using (var form=BuildForm(out snapshot)) Application.Run(form);
            return 0;
        } catch (Exception ex) {
            MessageBox.Show(ex.Message,"TGG Studio Connect",MessageBoxButtons.OK,MessageBoxIcon.Error);
            return 1;
        }
    }
}