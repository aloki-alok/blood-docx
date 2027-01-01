#!/bin/sh
set -eu
dir=$1; file=$2; shift 2
mkdir -p "$dir"; rm -rf "$dir"/*.cpuprofile "$dir/npm"; cp -R npm "$dir/npm"
blood build --release blood_docx --symbols --emit cdylib --target wasm32-unknown-unknown --wasm-stack-size 8388608 "$@" -o "$dir/npm/blood-docx.wasm" | tail -1
cat > "$dir/run.js" <<'J'
const d=require("./npm");(async()=>{const b=require("fs").readFileSync(process.argv[2]);const t=[];for(let i=0;i<150;i++){const s=performance.now();await d.convertToHtml({buffer:b});t.push(performance.now()-s)}t.sort((a,b)=>a-b);console.log("median ms",t[75].toFixed(2),"best",t[0].toFixed(2))})()
J
(cd "$dir" && node --cpu-prof --cpu-prof-dir="$dir" run.js "$file")
node -e 'const fs=require("fs"),dir=process.argv[1];const p=JSON.parse(fs.readFileSync(dir+"/"+fs.readdirSync(dir).find(f=>f.endsWith(".cpuprofile"))));const self={},by=Object.fromEntries(p.nodes.map(n=>[n.id,n]));let tot=0;p.samples.forEach((s,i)=>{const n=(by[s].callFrame.functionName||"?").replace(/\$[0-9a-f]{32}$/,"");self[n]=(self[n]||0)+p.timeDeltas[i];tot+=p.timeDeltas[i]});Object.entries(self).sort((a,b)=>b[1]-a[1]).slice(0,16).forEach(([n,t])=>console.log((100*t/tot).toFixed(1)+"%",n.slice(0,90)))' "$dir"
