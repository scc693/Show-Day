if(location.origin!=='https://showday-2.clearteck.org'||new URLSearchParams(location.search).has('shared')){
  document.body.textContent='This preview requires the private 2.0 address without shared flags.'
}else{
  const query=new URLSearchParams(location.search)
  try{
    if(query.has('desk')||query.has('kiosk')||query.has('fair')){
      await import('./desk.js')
    }else{
      document.querySelector('link[rel=stylesheet]').href='./suite.css'
      await import('./suite.js')
    }
  }
  catch{document.body.textContent='The private preview is unavailable. Reload to sign in again.'}
}
