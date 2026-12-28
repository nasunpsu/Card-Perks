import {
  readFileSync as read,
  writeFileSync,
  mkdirSync,
  readdirSync,
} from "node:fs";
const files = [
  "index.html",
  "touch.png",
  "manifest.webmanifest",
  "sdk.js",
  "app.js",
  "quarters.js",
  "picker.js",
  "catalog.js",
  "config.js",
  "storage.js",
  "backup.js",
  "periods.js",
  "annual.js",
  "cloud.js",
  ...readdirSync(".").filter((f) => f.endsWith(".png")),
  ...readdirSync("icons")
    .filter((f) => f.endsWith(".svg"))
    .map((f) => "icons/" + f),
];
const assets = {};
for (const f of files) {
  // Start with the bundled calendar even before the live feed responds.
  const bytes = f === "quarters.js"
    ? Buffer.from(read(f, "utf8") + "\nmergeQuarters(" + read("data/quarters.json", "utf8") + ");\n")
    : read(f);
  const type = {
    html: "text/html; charset=utf-8",
    png: "image/png",
    js: "text/javascript; charset=utf-8",
    svg: "image/svg+xml",
    webmanifest: "application/manifest+json",
  }[f.split(".").pop()];
  assets["/" + f] = [
    bytes.toString("base64"),
    bytes[0] === 255
      ? "image/jpeg"
      : bytes.subarray(0, 4).toString() === "RIFF"
        ? "image/webp"
        : type,
  ];
}
const code = [
  "config.js",
  "catalog.js",
  "annual.js",
  "storage.js",
  "server/api.mjs",
]
  .map((f) => read(f, "utf8"))
  .join("\n");
mkdirSync("build", { recursive: true });
writeFileSync(
  "build/worker.mjs",
  code +
    "\nconst assets=" +
    JSON.stringify(assets) +
    `
export default {async fetch(request,env){
 const path=new URL(request.url).pathname
 if(path==="/quarters.json"){
  try{
   const res=await fetch("https://raw.githubusercontent.com/nasunpsu/Card-Perks/main/data/quarters.json",{redirect:"error",signal:AbortSignal.timeout(6000)});
   if(!res.ok)throw Error();
   const data=await res.json();
   if(!data.chase||!data.discover)throw Error();
   return Response.json(data,{headers:{"Cache-Control":"public, max-age=1800"}});
  }catch{return Response.json(${read("data/quarters.json", "utf8")},{headers:{"X-Fallback":"1"}})}
 }
 if(path.startsWith('/api/'))return handle(request,env,cloudConfig,validCards)
 const file=assets[path==='/'?'/index.html':path]
 if(!file)return new Response('Not found',{status:404})
 return new Response(Uint8Array.from(atob(file[0]),v=>v.charCodeAt(0)),{headers:{'Content-Type':file[1],'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
}}
`,
);
