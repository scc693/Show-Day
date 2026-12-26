import {stripTypeScriptTypes} from 'node:module'
import {mkdirSync,readFileSync,writeFileSync,readdirSync} from 'node:fs'

mkdirSync('public/core',{recursive:true})
for(const file of readdirSync('src').filter(name=>name.endsWith('.ts'))){
  const js=stripTypeScriptTypes(readFileSync('src/'+file,'utf8'))
    .replaceAll(".ts'",".js'")
  writeFileSync('public/core/'+file.replace('.ts','.js'),js)
}
