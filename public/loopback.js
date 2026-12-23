if(location.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(location.hostname) && !new URLSearchParams(location.search).has('shared')){
  await import('./workspace.js')
}else{
  document.body.textContent='Skunkworks requires local practice. Open http://127.0.0.1:8173/ without shared flags.'
}
