import {check,fields,validate} from './rules.js'

const header=[...fields,'award']
const encoder=new TextEncoder()
export const maxBytes=6*1024*1024
const escapeCell=v=>'"'+String(v).replace(/^[=+@'\-\t\r]/,"'$&").replaceAll('"','""')+'"'
export function csv(rows,cols=header) {
  return '\uFEFF'+[cols,...rows.map(r=>cols.map(k=>r[k]))].map(row=>row.map(escapeCell).join(',')).join('\r\n')+'\r\n'
}
export function parseCSV(text) {
  // Single-line fields only. Preserve leading zeros, commas, apostrophes and double quotes.
  const lines=text.replace(/^\uFEFF/,'').replace(/\r?\n$/,'').split(/\r?\n/)
  check(lines.length>=2 && lines.length<=2501,'Expected 1–2,500 backup entries.')
  const parse=line=>{
    const result=[]
    let i=0
    for(;;) {
      let v=''
      if(line[i]==='"') {
        i++
        for(;;) {
          check(i<line.length,'Unclosed CSV quote.')
          if(line[i++]!=='"') v+=line[i-1]
          else if(line[i]!=='"') break
          else {v+='"';i++}
        }
      } else {
        while(i<line.length && line[i]!==',') {
          check(line[i]!=='"','Unexpected CSV quote.')
          v+=line[i++]
        }
      }
      result.push(v.replace(/^'(?=[=+@'\-])/,''))
      if(i===line.length) return result
      check(line[i++]===',' && result.length<header.length,'Unexpected CSV field.')
    }
  }
  check(JSON.stringify(parse(lines.shift()))===JSON.stringify(header),'Choose a full v0.3 backup. Reports omit contact details.')
  return validate(lines.map((line,i)=>{
    const cells=parse(line)
    check(cells.length===header.length,'Wrong field count on line '+(i+2))
    return Object.fromEntries(header.map((key,n)=>[key,cells[n]]))
  }))
}

// One deterministic, uncompressed ZIP member. Import only this exact format,
// never extract paths, inflate arbitrary data, or use archive-provided filenames.
const name=encoder.encode('show-day-v03.csv')
function crc32(bytes) {
  let n=-1
  for(const b of bytes){
    n^=b
    for(let j=0;j<8;j++) n=(n>>>1)^((n&1)?0xedb88320:0)
  }
  return (n^-1)>>>0
}
export function archive(data) {
  const size=data.length, hash=crc32(data)
  const offset=30+name.length+size, dirSize=46+name.length
  const out=new Uint8Array(offset+dirSize+22), view=new DataView(out.buffer)
  let i=0
  function word(x){view.setUint16(i,x,true);i+=2}
  function dword(x){view.setUint32(i,x,true);i+=4}
  function add(a){out.set(a,i);i+=a.length}
  function attributes(){
    word(20);word(0);word(0);word(0);word(33)
    dword(hash);dword(size);dword(size);word(name.length);word(0)
  }
  dword(0x04034b50);attributes();add(name);add(data)
  dword(0x02014b50);word(20);attributes()
  word(0);word(0);word(0);dword(0);dword(0);add(name)
  dword(0x06054b50);word(0);word(0);word(1);word(1)
  dword(dirSize);dword(offset);word(0)
  return out
}
export function restore(bytes,zip) {
  check(bytes.length<=maxBytes,'Backup exceeds 6 MiB.')
  if(zip) {
    const data=bytes.subarray(30+name.length,bytes.length-46-name.length-22)
    const expected=archive(data)
    check(bytes.length===expected.length && bytes.every((v,i)=>v===expected[i]),'Damaged or unsupported ZIP. Choose the original Show Day ZIP or extract and select its CSV.')
    bytes=data
  }
  return parseCSV(new TextDecoder('utf-8',{fatal:true}).decode(bytes))
}
