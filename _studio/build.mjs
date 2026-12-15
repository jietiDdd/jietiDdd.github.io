import { build } from "esbuild";
import fs from "node:fs";

const result = await build({
  entryPoints: ["app.js"],
  bundle: true,
  minify: true,
  write: false,
  outdir: "dist",
  loader: { ".woff2": "dataurl", ".woff": "dataurl", ".ttf": "dataurl" },
});
const read = (p) => fs.readFileSync(p, "utf8");
const licenses = read("fluid/LICENSE").replaceAll("<", "&lt;");
const extraLicenses = fs
  .readdirSync("node_modules", { recursive: true })
  .filter((f) => /(?:^|[\\/])licen[sc]e(?:\.md|\.txt)?$/i.test(f))
  .map((f) => f + "\n" + read("node_modules/" + f))
  .join("\n")
  .replaceAll("<", "&lt;");
const asset = (name) =>
  "data:image/jpeg;base64," +
  fs.readFileSync("../img/" + name + ".jpg").toString("base64");
const math = read("node_modules/mathjax/es5/tex-svg.js").replaceAll(
  "</script",
  "<\\/script",
);
const html = read("index.html")
  .replace(
    "<body>",
    () =>
      '<body><script>window.MathJax={startup:{typeset:false},tex:{packages:["base","ams","newcommand","noundefined"]},svg:{fontCache:"local"}};</script><script>' +
      math +
      "</script>",
  )
  .replace("AVATAR", asset("avatar"))
  .replace(
    "</body>",
    () => "<pre hidden>" + extraLicenses + licenses + "</pre></body>",
  )
  .replace("/*CSS*/", () =>
    read("style.css").replace("BANNER", asset("aleister")),
  )
  .replace("/*JS*/", () =>
    result.outputFiles
      .find((f) => f.path.endsWith(".js"))
      .text.replace(/<\/script/gi, "<\\/script"),
  );
function write(file, data) {
  fs.writeFileSync(
    file,
    html.replace(
      ">SEED<",
      () => ">" + JSON.stringify(data).replaceAll("<", "\\u003c") + "<",
    ),
  );
}
fs.mkdirSync("../admin", { recursive: true });
write("../admin/index.html", { posts: [], images: {} });
