export const departments = {
  'Baked goods':['croissant','#fff0cf','#995316'],
  'Needlework':['scissors','#f6e2e4','#a33e54'],
  'Horticulture':['sprout','#dceedd','#286644'],
  'Photography':['camera','#e0ecfb','#335c92'],
  'Preserves':['cherry','#fce3d5','#aa4825'],
  'Fine arts':['palette','#eee5fb','#6a4999'],
  'Floriculture':['flower-2','#f8e1f0','#923667']
}
export const fairs=['Pine Valley Fair','Cedar County Fair']
export const roles=['Fair manager','Volunteer','Vendor','Booth renter','Map editor','Technical admin']
export const statuses=['Checked in','Expected','Judged']
export function seed(id){
  const names=id?['Sam Clover','Lee Pine','Mika Grey','Bea Alder']:['Clara Bennett','June Foster','Eli Harper','Nora Hayes','Owen Brooks','Ivy Carter','Hazel Reed','Theo Ellis','Ada Sawyer','Max Parker','Finn Hale','Mia Wilder']
  const titles=id?['Honey oat loaf','Cedar quilt','Yellow squash','Lake at dusk','Pear butter','The little bridge']:['Dutch apple pie','Starburst quilt','Heirloom tomatoes','Morning mist','Wild berry jam','Prairie sunset','Dinner plate dahlias','Rosemary sourdough','Cable knit cardigan','Blue hubbard squash','After the rain','Dill pickles','Woodland study','Garden roses','Lemon pound cake','Woven scarf','Sugar snap peas','Barn at dusk']
  return {
    people:names.map((name,i)=>({name,group:i%3===2?'Junior':'Adult'})),
    entries:titles.map((name,i)=>({name,owner:i%names.length,dept:Object.keys(departments)[i%7],table:'ABCDEF'[i%6]+(1+Math.floor(i/6)),status:statuses[[0,0,1,2,0,1,0,2,0][i%9]]})),
    team:[{name:id?'Robin Hill':'Alex Stone',role:'Volunteer'},{name:id?'Milo Snow':'Eden Fox',role:'Map editor'}],
    manager:id?'Drew Finch':'Alice Green',
    spaces:[{name:id?'Cedar Cider':'Valley Orchard',booth:'V12',note:'Fresh cider and apple fritters',ready:false},{name:id?'Clay Club':'Pine Quilters',booth:'B04',note:'Community workshop',ready:false}],
    closed:[]
  }
}
