if(location.origin!=='https://showday-2.clearteck.org'||new URLSearchParams(location.search).has('shared')){
  document.body.textContent='This preview requires the private 2.0 address without shared flags.'
}else{
  try{await import('./desk.js')}
  catch{document.body.textContent='The private preview is unavailable. Reload to sign in again.'}
}
