$ErrorActionPreference = 'Stop'

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
Add-Type -AssemblyName System.Web.Extensions

$references = @(
  [System.Windows.Forms.Form].Assembly.Location,
  [System.Drawing.Bitmap].Assembly.Location,
  [System.Web.Script.Serialization.JavaScriptSerializer].Assembly.Location
)

$source = @'
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Text;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

public sealed class AgentPointerForm : Form
{
    private const int WsExTransparent = 0x00000020;
    private const int WsExLayered = 0x00080000;
    private const int WsExToolWindow = 0x00000080;
    private const int WsExNoActivate = 0x08000000;
    private readonly JavaScriptSerializer json = new JavaScriptSerializer();
    private bool pointerVisible;
    private int pointerX = 120;
    private int pointerY = 120;
    private int cursorSize = 42;
    private string pointerLabel = "";
    private Bitmap cursorImage;

    protected override bool ShowWithoutActivation { get { return true; } }

    protected override CreateParams CreateParams
    {
        get
        {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= WsExTransparent | WsExLayered | WsExToolWindow | WsExNoActivate;
            return cp;
        }
    }

    public AgentPointerForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        StartPosition = FormStartPosition.Manual;
        Bounds = SystemInformation.VirtualScreen;
        ShowInTaskbar = false;
        TopMost = true;
        BackColor = Color.Magenta;
        TransparencyKey = Color.Magenta;
        SetStyle(ControlStyles.UserPaint | ControlStyles.AllPaintingInWmPaint | ControlStyles.OptimizedDoubleBuffer, true);
    }

    public void ApplyPointer(string body)
    {
        Dictionary<string, object> value = json.Deserialize<Dictionary<string, object>>(body);
        object raw;
        string action = value.TryGetValue("action", out raw) ? Convert.ToString(raw) : "";
        if (value.TryGetValue("label", out raw)) pointerLabel = Convert.ToString(raw) ?? "";
        if (action == "hide") pointerVisible = false;
        else if (action == "show") pointerVisible = true;
        else if (action == "move")
        {
            pointerX = ReadInt(value, "x", pointerX);
            pointerY = ReadInt(value, "y", pointerY);
            pointerVisible = true;
        }
        else throw new ArgumentException("Invalid pointer action.");
        Invalidate();
    }

    public void ApplyStyle(string body)
    {
        Dictionary<string, object> value = json.Deserialize<Dictionary<string, object>>(body);
        object raw;
        Dictionary<string, object> settings = value.ContainsKey("settings") ? value["settings"] as Dictionary<string, object> : null;
        if (settings != null)
        {
            if (settings.TryGetValue("cursorSize", out raw)) cursorSize = Clamp(ReadInt(settings, "cursorSize", cursorSize), 24, 80);
        }
        string path = value.TryGetValue("cursorPath", out raw) ? Convert.ToString(raw) : "";
        Bitmap nextImage = null;
        if (!String.IsNullOrEmpty(path) && File.Exists(path))
        {
            using (Image source = Image.FromFile(path)) nextImage = new Bitmap(source);
        }
        if (cursorImage != null) cursorImage.Dispose();
        cursorImage = nextImage;
        Invalidate();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        base.OnPaint(e);
        if (!pointerVisible) return;
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.None;
        g.InterpolationMode = InterpolationMode.NearestNeighbor;
        g.PixelOffsetMode = PixelOffsetMode.Half;
        g.TextRenderingHint = TextRenderingHint.AntiAliasGridFit;
        float x = pointerX - Bounds.Left;
        float y = pointerY - Bounds.Top;

        if (cursorImage != null)
        {
            g.DrawImage(cursorImage, new RectangleF(x, y, cursorSize, cursorSize));
        }
        else
        {
            float scale = cursorSize / 42f;
            PointF[] points = new PointF[] {
                new PointF(x, y), new PointF(x + 2 * scale, y + 31 * scale),
                new PointF(x + 10 * scale, y + 23 * scale), new PointF(x + 17 * scale, y + 38 * scale),
                new PointF(x + 23 * scale, y + 35 * scale), new PointF(x + 16 * scale, y + 20 * scale),
                new PointF(x + 30 * scale, y + 19 * scale)
            };
            using (GraphicsPath path = new GraphicsPath())
            using (SolidBrush brush = new SolidBrush(Color.White))
            using (Pen outline = new Pen(Color.Black, 2f))
            {
                path.AddPolygon(points);
                g.FillPath(brush, path);
                g.DrawPath(outline, path);
            }
        }

        if (!String.IsNullOrWhiteSpace(pointerLabel))
        {
            using (Font font = new Font("Segoe UI", 10f, FontStyle.Regular, GraphicsUnit.Point))
            using (StringFormat format = new StringFormat())
            {
                format.Trimming = StringTrimming.EllipsisWord;
                format.FormatFlags = StringFormatFlags.LineLimit;
                SizeF measured = g.MeasureString(pointerLabel, font, 320, format);
                float width = Math.Min(320, Math.Max(64, measured.Width + 24));
                float height = Math.Max(32, Math.Min(72, measured.Height + 16));
                float left = x + cursorSize + 9;
                float top = y + 2;
                if (left + width > ClientSize.Width) left = Math.Max(4, x - width - 9);
                if (top + height > ClientSize.Height) top = Math.Max(4, y - height - 2);
                RectangleF box = new RectangleF(left, top, width, height);
                using (GraphicsPath panel = RoundedRectangle(box, 7))
                using (SolidBrush background = new SolidBrush(Color.FromArgb(242, 45, 45, 49)))
                using (SolidBrush text = new SolidBrush(Color.FromArgb(245, 245, 248)))
                {
                    g.FillPath(background, panel);
                    g.DrawString(pointerLabel, font, text, new RectangleF(left + 12, top + 7, width - 24, height - 14), format);
                }
            }
        }
    }

    private static GraphicsPath RoundedRectangle(RectangleF rect, float radius)
    {
        float diameter = radius * 2;
        GraphicsPath path = new GraphicsPath();
        path.AddArc(rect.X, rect.Y, diameter, diameter, 180, 90);
        path.AddArc(rect.Right - diameter, rect.Y, diameter, diameter, 270, 90);
        path.AddArc(rect.Right - diameter, rect.Bottom - diameter, diameter, diameter, 0, 90);
        path.AddArc(rect.X, rect.Bottom - diameter, diameter, diameter, 90, 90);
        path.CloseFigure();
        return path;
    }

    private static int ReadInt(Dictionary<string, object> value, string key, int fallback)
    {
        object raw;
        return value.TryGetValue(key, out raw) ? Convert.ToInt32(raw) : fallback;
    }

    private static int Clamp(int value, int min, int max) { return Math.Max(min, Math.Min(max, value)); }

}

public static class AgentPointerHost
{
    private const int Port = 43187;
    private static readonly JavaScriptSerializer Json = new JavaScriptSerializer();
    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    public static void Run()
    {
        SetProcessDPIAware();
        AgentPointerForm form = new AgentPointerForm();
        IntPtr handle = form.Handle;
        TcpListener listener = new TcpListener(System.Net.IPAddress.Loopback, Port);
        listener.Start();
        Thread accept = new Thread(delegate()
        {
            while (true)
            {
                TcpClient client;
                try { client = listener.AcceptTcpClient(); }
                catch { return; }
                ThreadPool.QueueUserWorkItem(delegate(object item) { Handle((TcpClient)item, form); }, client);
            }
        });
        accept.IsBackground = true;
        accept.Start();
        Application.Run(form);
        listener.Stop();
    }

    private static void Handle(TcpClient client, AgentPointerForm form)
    {
        using (client)
        {
            try
            {
                NetworkStream stream = client.GetStream();
                byte[] buffer = new byte[32768];
                int count = 0;
                int headerEnd = -1;
                while (count < 16384 && headerEnd < 0)
                {
                    int n = stream.Read(buffer, count, buffer.Length - count);
                    if (n <= 0) return;
                    count += n;
                    headerEnd = FindHeaderEnd(buffer, count);
                }
                if (headerEnd < 0) { Respond(stream, 413, "{\"ok\":false}"); return; }

                string headers = Encoding.ASCII.GetString(buffer, 0, headerEnd);
                string[] lines = headers.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                string[] first = lines[0].Split(' ');
                if (first.Length < 2) { Respond(stream, 400, "{\"ok\":false}"); return; }
                string method = first[0].ToUpperInvariant();
                string path = first[1].Split('?')[0];
                int contentLength = 0;
                bool crossSite = false;
                bool hasOrigin = false;
                string host = "";
                foreach (string line in lines)
                {
                    int split = line.IndexOf(':');
                    if (split < 0) continue;
                    string key = line.Substring(0, split).Trim();
                    string value = line.Substring(split + 1).Trim();
                    if (key.Equals("Content-Length", StringComparison.OrdinalIgnoreCase)) Int32.TryParse(value, out contentLength);
                    if (key.Equals("Sec-Fetch-Site", StringComparison.OrdinalIgnoreCase) && value.Equals("cross-site", StringComparison.OrdinalIgnoreCase)) crossSite = true;
                    if (key.Equals("Origin", StringComparison.OrdinalIgnoreCase)) hasOrigin = true;
                    if (key.Equals("Host", StringComparison.OrdinalIgnoreCase)) host = value;
                }
                if (crossSite || hasOrigin || (host != "127.0.0.1:43187" && host != "localhost:43187")) { Respond(stream, 403, "{\"ok\":false}"); return; }
                if ((method == "GET" || method == "POST") && path == "/health") { Respond(stream, 200, "{\"ok\":true}"); return; }
                if (method != "POST" || (path != "/pointer" && path != "/style")) { Respond(stream, 404, "{\"ok\":false}"); return; }
                if (contentLength < 0 || contentLength > 16384) { Respond(stream, 413, "{\"ok\":false}"); return; }

                int bodyStart = headerEnd + 4;
                while (count - bodyStart < contentLength)
                {
                    int n = stream.Read(buffer, count, buffer.Length - count);
                    if (n <= 0) return;
                    count += n;
                }
                string body = Encoding.UTF8.GetString(buffer, bodyStart, contentLength);
                if (path == "/pointer")
                {
                    Dictionary<string, object> value = Json.Deserialize<Dictionary<string, object>>(body);
                    object raw;
                    string action = value.TryGetValue("action", out raw) ? Convert.ToString(raw) : "";
                    if (action != "show" && action != "move" && action != "hide") { Respond(stream, 400, "{\"ok\":false}"); return; }
                }
                form.BeginInvoke(new Action(delegate
                {
                    if (path == "/style") form.ApplyStyle(body);
                    else form.ApplyPointer(body);
                }));
                Respond(stream, 200, "{\"ok\":true,\"queued\":true}");
            }
            catch { try { Respond(client.GetStream(), 400, "{\"ok\":false}"); } catch { } }
        }
    }

    private static int FindHeaderEnd(byte[] buffer, int count)
    {
        for (int i = 3; i < count; i++)
            if (buffer[i - 3] == 13 && buffer[i - 2] == 10 && buffer[i - 1] == 13 && buffer[i] == 10) return i - 3;
        return -1;
    }

    private static void Respond(NetworkStream stream, int status, string body)
    {
        byte[] data = Encoding.UTF8.GetBytes(body);
        string reason = status == 200 ? "OK" : status == 403 ? "Forbidden" : status == 404 ? "Not Found" : status == 413 ? "Payload Too Large" : "Bad Request";
        string header = "HTTP/1.1 " + status + " " + reason + "\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: " + data.Length + "\r\nCache-Control: no-store\r\nConnection: close\r\n\r\n";
        byte[] prefix = Encoding.ASCII.GetBytes(header);
        stream.Write(prefix, 0, prefix.Length);
        stream.Write(data, 0, data.Length);
        stream.Flush();
    }
}
'@

Add-Type -TypeDefinition $source -ReferencedAssemblies $references
[AgentPointerHost]::Run()
