if(location.protocol==='http:' && ['127.0.0.1','localhost','[::1]'].includes(location.hostname) && !new URLSearchParams(location.search).has('shared')){
  const query=new URLSearchParams(location.search)
  if((query.has('suite')||query.has('visit'))&&!query.has('kiosk')){
    document.querySelector('link[rel=stylesheet]').href='./suite.css'
    try{await import('./suite.js')}
    catch(error){document.body.textContent='Cannot load the local suite. Run node build.mjs, then reload. '+error.message}
  }
  else if(new URLSearchParams(location.search).has('classic') && !new URLSearchParams(location.search).has('kiosk')){
    document.querySelector('link[rel=stylesheet]').href='./workspace.css'
    await import('./workspace.js')
  }
  else await import('./desk.js')
}else{
  document.body.textContent='Skunkworks requires local practice. Open http://127.0.0.1:8173/ without shared flags.'
}
