// Run from the repository root after npm run build. The release builder never reads this directory.
import {cp,mkdir,readFile,writeFile} from 'node:fs/promises'
const out='artifacts/review-prototype'
await mkdir(out,{recursive:true})
await cp('dist',out,{recursive:true})
for (const name of ['prototype.css','prototype.js']) await cp('docs/usability/'+name,out+'/'+name)
const html=await readFile('dist/index.html','utf8')
await writeFile(out+'/index.html',html.replace('</head>','<link rel="stylesheet" href="prototype.css">\n<script type="module" src="prototype.js"></script>\n</head>'))
console.log('Load '+out+' as an unpacked extension in a separate test profile.')
