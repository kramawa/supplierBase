'use strict';
const auth = document.querySelector('#auth');
if (auth) initialiseAccount().catch(() => {
  auth.querySelector('[role=status]').textContent = 'The account service is currently unavailable.';
});
async function request(path, fields) {
  const options = fields ? {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(fields)} : {};
  const response = await fetch('/api/'+path, {...options,credentials:'same-origin',cache:'no-store'});
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Please try again.');
  return data;
}
async function initialiseAccount() {
  const status = auth.querySelector('[role=status]');
  const button = auth.querySelector('button');
  if (location.protocol === 'file:') {
    status.textContent = 'Account access requires the hosted platform.';
    return;
  }
  const {available,user} = await request('session');
  if (!available) return;
  if (user) {
    if (!document.querySelector('#workspace')) { location.replace('access.html'); return; }
    const records = user.verified ? (await request('directory')).profiles : [];
    openWorkspace(user.role,records);
    setupInbox(user.mail);
    const area = document.querySelector('#workspace-tools');
    area.inert = !user.verified;
    area.classList.toggle('locked-tools',!user.verified);
    area.querySelectorAll('input,select,button').forEach(element => {
      if (!user.verified) element.disabled = true;
    });
    document.querySelector('#account-state').textContent = user.company + (user.verified ? ' · Verified company' : ' · Verification pending');
    document.querySelector('#gate-note').hidden = user.verified;
    document.querySelector('#logout').addEventListener('click', async () => {
      try {await request('logout',{}); location.replace('access.html');}
      catch {document.querySelector('#account-state').textContent = 'Sign-out failed. Please try again.';}
    });
    return;
  }
  button.disabled = false;
  status.textContent = '';
  auth.addEventListener('submit',async event => {
    event.preventDefault();
    if (button.disabled) return;
    button.disabled = true;
    try {
      await request(auth.dataset.mode,Object.fromEntries(new FormData(auth)));
      auth.reset();
      location.replace('access.html');
    } catch(error) {status.textContent = error.message; button.disabled = false;}
  });
}
addEventListener('pageshow',event=>{if (event.persisted && auth) location.reload();});
function openWorkspace(role,records) {
  document.querySelector('#signin').replaceWith(document.querySelector('#workspace').content.cloneNode(true));
  const grid = document.querySelector('#matches');
  const profile = document.querySelector('#profile');
  const search = document.querySelector('#search');
  const target = document.querySelector('#role');
  const results = document.querySelector('#results');
  document.querySelector('#memberRole').textContent = role + ' workspace';
  target.value = role === 'OEM' ? 'Supplier' : 'OEM';
  profile.elements.role.value = role;
  profile.elements.role.disabled = true;
  const focusFields = {Operations:['Production sites','Product portfolio'],Assurance:['ESG disclosures','Supplier assurance rating','ISO 9001 certification','TISAX assessment'],Company:['Shareholders','Founding date','Financial stability']};
  function render() {
    const terms = document.querySelector('#brief').value.toLowerCase().match(/[\p{L}\p{N}-]+/gu) || [];
    const focus = focusFields[document.querySelector('#filter').value] || [];
    const matches = records.filter(r => r && r.role === target.value).map(record => {
      const content = Object.entries(record).filter(([,v])=>v).flat().join(' ').toLowerCase();
      const hits = terms.filter(word => content.includes(word)).length;
      return {record,hits,score:hits*10 + focus.filter(field=>record[field]).length};
    }).filter(item=>!terms.length || item.hits).sort((a,b)=>b.score-a.score).slice(0,6);
    grid.replaceChildren();
    for (const {record} of matches) {
      const card = document.createElement('details');
      const title = document.createElement('summary');
      title.textContent = record['Company name'];
      card.append(title);
      for (const [key,value] of Object.entries(record)) {
        if (!value || key === 'Company name') continue;
        const line = document.createElement('p');
        line.textContent = key + ': ' + value;
        card.append(line);
      }
      grid.append(card);
    }
    results.textContent = matches.length + ' matching profiles';
  }
  search.addEventListener('submit',event=>{event.preventDefault();render();});
  profile.addEventListener('submit',event=>{
    event.preventDefault();
    records.push({...Object.fromEntries(new FormData(profile)),role});
    profile.reset();
    profile.elements.role.value = role;
    target.value = role;
    document.querySelector('#brief').value = '';
    document.querySelector('#draft').open = false;
    render();
  });
  render();
}
function setupInbox(initial) {
  const toggle=document.querySelector('#inbox-toggle');
  const panel=document.querySelector('#inbox');
  const badge=document.querySelector('#unread');
  const form=document.querySelector('#code-form');
  const enter=document.querySelector('#show-code');
  const send=document.querySelector('#send-code');
  const status=document.querySelector('#mail-status');
  function render(mail) {
    badge.hidden=!mail.unread;
    enter.hidden=mail.confirmed;
    send.hidden=mail.confirmed;
    send.disabled=!mail.configured;
    if(mail.confirmed) form.hidden=true;
    document.querySelector('#mail-intro').textContent=mail.confirmed ? 'Your email address is confirmed. Company review is separate.' : 'Your account is ready. You can confirm your email address at any time. Company review runs separately.';
    if(!mail.configured) status.textContent='Email delivery is not connected yet.';
  }
  render(initial);
  toggle.addEventListener('click',async()=>{
    panel.hidden=!panel.hidden;
    toggle.setAttribute('aria-expanded',String(!panel.hidden));
    if(!panel.hidden && !badge.hidden){
      try {render(await request('mail/read',{}));} catch(error){status.textContent=error.message;}
    }
  });
  panel.addEventListener('keydown',event=>{
    if(event.key==='Escape'){panel.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.focus();}
  });
  enter.addEventListener('click',()=>{form.hidden=false;form.elements.code.focus();});
  send.addEventListener('click',async()=>{
    send.disabled=true;
    try {render(await request('mail/send',{}));status.textContent='Code requested. Check your inbox.';}
    catch(error){status.textContent=error.message;}
    finally{send.disabled=false;}
  });
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    try {render(await request('mail/confirm',{code:form.elements.code.value}));form.reset();status.textContent='Email confirmed.';}
    catch(error){status.textContent=error.message;}
  });
}
