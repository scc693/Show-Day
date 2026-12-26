import {seed} from './fixtures.js'
export const environment='Local practice'
export const key=i=>'showday.lab.v1.'+i
export const load=i=>JSON.parse(localStorage.getItem(key(i)))??seed(i)
export const persist=(i,state)=>localStorage.setItem(key(i),JSON.stringify(state))
export * as officeTools from './office.js'
