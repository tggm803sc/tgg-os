using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
using System.Drawing;

namespace TggDesktop;
static class Program
{
    [STAThread]
    static void Main(string[] args)
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new StudioWindow(args.Contains("--cctv")?"cctv":args.Contains("--piano")?"piano":args.Contains("--fx")?"fx":"studio"));
    }
}
sealed class StudioWindow : Form
{
    const string Host = "tgg.local";
    readonly WebView2 browser = new() { Dock = DockStyle.Fill };
    readonly Button studio = new(){ Text="TGG Sound Studio",AutoSize=true,BackColor=Color.FromArgb(234,182,85),ForeColor=Color.Black,FlatStyle=FlatStyle.Flat };
    readonly Button camera = new(){ Text="TGG CCTV",AutoSize=true,BackColor=Color.FromArgb(33,36,42),ForeColor=Color.White,FlatStyle=FlatStyle.Flat };
    readonly Button piano = new(){Text="TGG Piano",AutoSize=true,FlatStyle=FlatStyle.Flat};
    readonly Button fx = new(){Text="TGG FX Lab",AutoSize=true,FlatStyle=FlatStyle.Flat};
    string mode; bool initialized;
    public StudioWindow(string initialMode)
    {
        mode=initialMode; Text="TGG Desktop 2027"; Width=1450; Height=900; MinimumSize=new Size(560,450); BackColor=Color.FromArgb(13,15,18);
        var tools=new FlowLayoutPanel { Dock=DockStyle.Top, Height=47, Padding=new Padding(7), BackColor=Color.FromArgb(24,27,33) };
        tools.Controls.Add(studio);tools.Controls.Add(piano);tools.Controls.Add(fx);tools.Controls.Add(camera);Controls.Add(browser);Controls.Add(tools);
        studio.Click+=(_,_)=>Switch("studio");camera.Click+=(_,_)=>Switch("cctv");piano.Click+=(_,_)=>Switch("piano");fx.Click+=(_,_)=>Switch("fx");
        Shown+=async(_,_)=>await Initialize();
    }
    static bool Trusted(string raw) => Uri.TryCreate(raw,UriKind.Absolute,out var u)&&u.Scheme=="https"&&u.Host==Host&&u.Port==443;
    async Task Initialize()
    {
        try
        {
            string assets=Path.Combine(AppContext.BaseDirectory,"assets");
            if(new[]{"index.html","cctv.html","piano.html","fx.html"}.Any(f=>!File.Exists(Path.Combine(assets,f))))throw new FileNotFoundException("Missing TGG assets.");
            var data=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"TGG","Desktop-2027");
            var env=await CoreWebView2Environment.CreateAsync(null,data);
            await browser.EnsureCoreWebView2Async(env);
            var core=browser.CoreWebView2;
            core.SetVirtualHostNameToFolderMapping(Host,assets,CoreWebView2HostResourceAccessKind.DenyCors);
            core.Settings.AreDevToolsEnabled=false;core.Settings.AreDefaultContextMenusEnabled=true;
            core.Settings.IsWebMessageEnabled=false;core.Settings.AreHostObjectsAllowed=false;
            core.NavigationStarting+=(_,e)=>{if(!Trusted(e.Uri))e.Cancel=true;};
            core.NewWindowRequested+=(_,e)=>e.Handled=true;
            core.PermissionRequested+=(_,e)=>{
                if(!Trusted(e.Uri)){e.State=CoreWebView2PermissionState.Deny;return;}
                if((e.PermissionKind==CoreWebView2PermissionKind.Microphone && mode!="studio"&&mode!="cctv")||(e.PermissionKind!=CoreWebView2PermissionKind.Microphone && (e.PermissionKind!=CoreWebView2PermissionKind.Camera||mode!="cctv"))){e.State=CoreWebView2PermissionState.Deny;return;}
                var kind=e.PermissionKind==CoreWebView2PermissionKind.Camera?"camera":"microphone";
                e.State=MessageBox.Show(this,$"Allow TGG to use your {kind} for this session?","TGG privacy",MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes?CoreWebView2PermissionState.Allow:CoreWebView2PermissionState.Deny;
                e.SavesInProfile=false;
            };
            // Leave the WebView2 built-in file chooser and download UI enabled.
            initialized=true;Navigate();
        }
        catch(Exception ex)
        {
            MessageBox.Show(this,"TGG Desktop requires Microsoft's free WebView2 runtime.\n"+ex.Message,"Startup failed",MessageBoxButtons.OK,MessageBoxIcon.Error);
        }
    }
    void Navigate(){if(!initialized)return;string file=mode=="studio"?"index.html":mode+".html";browser.CoreWebView2.Navigate("https://"+Host+"/"+file);Text="TGG "+(mode=="studio"?"Sound Studio":mode=="cctv"?"CCTV":mode=="piano"?"Piano":"FX Lab")+" 2027";foreach(var pair in new[]{(studio,"studio"),(camera,"cctv"),(piano,"piano"),(fx,"fx")}){pair.Item1.BackColor=mode==pair.Item2?Color.FromArgb(234,182,85):Color.FromArgb(33,36,42);pair.Item1.ForeColor=mode==pair.Item2?Color.Black:Color.White;}}
    void Switch(string nextMode){if(mode==nextMode||!initialized)return;if(MessageBox.Show(this,"Save any unsaved sessions or surveillance events before switching. Continue?","Switch TGG app",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes)return;mode=nextMode;Navigate();}
    protected override void OnFormClosing(FormClosingEventArgs e){if(initialized&&MessageBox.Show(this,"Save any unsaved sessions or events before closing. Exit?","Exit TGG",MessageBoxButtons.YesNo,MessageBoxIcon.Question)!=DialogResult.Yes){e.Cancel=true;return;}base.OnFormClosing(e);}
}
