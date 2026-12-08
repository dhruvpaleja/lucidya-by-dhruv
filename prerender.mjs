// Writes the rendered homepage into dist/index.html so every word is in the HTML (readable without JavaScript).
import fs from "node:fs";
import { render } from "./dist-ssr/entry-server.js";
const file = "dist/index.html";
const html = fs.readFileSync(file, "utf8").replace("<!--app-->", render());
fs.writeFileSync(file, html);
fs.rmSync("dist-ssr", { recursive: true, force: true });
const words = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, " ").replace(/<[^>]+>/g, " ").split(/\s+/).filter(Boolean).length;
console.log("prerendered, words in HTML:", words);
