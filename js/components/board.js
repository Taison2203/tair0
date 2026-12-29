/** Public noticeboard and a Telegram-approved owner desk. No credentials persist in storage. */
import { getLanguage, getLocale } from '../core/i18n.js?v=reception-20261119';
import { createReaction, observeView, releaseReactions } from './reactions.js?v=privacy-1';
import { API_ORIGIN as API, canUsePrivateActions, telegramPass } from '../core/api.js?v=privacy-1';
import { createOwnerMusic } from './ownerMusic.js?v=archive-phrase-1';
const words=(ru,en)=>getLanguage()==='en'?en:ru;
const node=(tag,props={},...children)=>{const e=document.createElement(tag);for(const [k,v] of Object.entries(props))if(k==='class')e.className=v;else if(k==='text')e.textContent=v;else if(k==='onClick')e.addEventListener('click',v);else e.setAttribute(k,v);for(const c of children)e.append(c);return e;};
export function initBoard(audio,music){
  let session='',login=null,pollTimer=null,busy=false,editing=null,fileId=null,posts=[],opener=null,showArchive=false;
  let stopViews=[];
  let listRevision=0, loginRevision=0;
  let sessionDeadline=0, expiryTimer;
  let musicShelf;
  const dialog=node('dialog',{class:'noticeboard-dialog','aria-labelledby':'noticeboard-title','data-no-translate':''});
  const close=node('button',{type:'button',class:'board-close',text:words('ЗАКРЫТЬ','CLOSE'),onClick:()=>dialog.close()});
  const board=node('section',{class:'noticeboard'});
  const heading=node('h2',{id:'noticeboard-title',text:words('ДОСКА ОБЪЯВЛЕНИЙ','NOTICEBOARD')});
  const sub=node('p',{class:'board-subtitle',text:words('Письма, находки и обновления от Таира.','Notes, discoveries and updates from Tair.')});
  const status=node('p',{class:'board-status',role:'status','aria-live':'polite'});
  const list=node('div',{class:'board-posts'});
  const owner=node('button',{type:'button',class:'board-tool','aria-controls':'board-owner','aria-expanded':'false',text:words('Вход владельца','Owner sign-in'),onClick:()=>{setPanelOpen(panel.hidden);if(!panel.hidden)panel.scrollIntoView({block:'nearest'});}});
  owner.hidden=!canUsePrivateActions();
  const refresh=node('button',{type:'button',class:'board-tool',text:words('Обновить','Refresh'),onClick:()=>loadPosts()});
  const archive=node('button',{type:'button',class:'board-tool',hidden:'',text:words('Архив записей','Archived notices'),onClick:()=>{showArchive=!showArchive;archive.textContent=showArchive?words('Вернуться к записям','Back to notices'):words('Архив записей','Archived notices');render();}});
  const panel=node('section',{class:'board-owner',id:'board-owner',hidden:'','aria-label':words('Кабинет владельца','Owner desk')});
  const loginBox=node('div');
  const loginStatus=node('p',{role:'status',class:'board-login-status'});
  const loginButton=node('button',{type:'button',class:'btn',text:words('Получить пропуск в Telegram','Get a Telegram pass'),onClick:startLogin});
  const telegram=node('a',{class:'board-telegram',target:'_blank',rel:'noopener noreferrer',hidden:'',text:words('Открыть бота и подтвердить код','Open bot and confirm code')});
  const check=node('button',{type:'button',class:'board-tool',hidden:'',text:words('Проверить подтверждение','Check confirmation'),onClick:checkLogin});
  loginBox.append(node('h3',{text:words('КАБИНЕТ ВЛАДЕЛЬЦА','OWNER DESK')}),node('p',{text:words('Подтвердите вход в своём боте. Код на сайте и в Telegram должен совпадать.','Confirm sign-in in your bot. The code here must match the code in Telegram.')}),loginButton,loginStatus,telegram,check);
  const form=node('form',{class:'board-editor',hidden:''});
  const title=node('input',{name:'title',required:'',maxlength:'120',autocomplete:'off'});
  const body=node('textarea',{name:'body',maxlength:'6000',rows:'7'});
  const file=node('input',{type:'file',accept:'image/*,application/pdf,text/plain,application/zip'});
  const published=node('input',{type:'checkbox'}),pinned=node('input',{type:'checkbox'});
  const fileStatus=node('p',{class:'board-file-status'});
  const submit=node('button',{type:'submit',class:'btn',text:words('ПОСТАВИТЬ ПЕЧАТЬ И СОХРАНИТЬ','STAMP AND SAVE')});
  const receipt=node('p',{class:'board-file-status',role:'status','aria-live':'polite',hidden:''});
  function feedback(text){
    receipt.hidden=false;
    receipt.textContent=text;
  }
  const editorTitle=node('h3',{text:words('НОВАЯ ЗАПИСЬ','NEW NOTICE')});
  const label=(text,control)=>node('label',{class:'board-field'},node('span',{text}),control);
  form.append(editorTitle,label(words('Заголовок','Title'),title),label(words('Текст','Text'),body),label(words('Вложение · до 6 МБ','Attachment · up to 6 MB'),file),node('p',{class:'board-help',text:words('PNG, JPEG, WebP, PDF, TXT, ZIP. Метаданные фотографий удаляются перед загрузкой. Файлы станут доступны всем после публикации.','PNG, JPEG, WebP, PDF, TXT, ZIP. Photo metadata is removed before upload. Files become public when published.')}),fileStatus,node('button',{type:'button',class:'board-tool',text:words('Убрать вложение','Remove attachment'),onClick:()=>{fileId=null;file.value='';fileStatus.textContent=words('Без вложения','No attachment');}}),label(words('Опубликовать для всех','Publish for everyone'),published),label(words('Закрепить наверху','Pin to top'),pinned),submit,node('button',{type:'button',class:'board-tool',text:words('Новая запись','New notice'),onClick:resetEditor}),node('button',{type:'button',class:'board-tool',text:words('Выйти из кабинета','Sign out'),onClick:logout}));
  submit.after(receipt);
  panel.append(loginBox,form);
  board.append(node('div',{class:'board-topbar'},node('header',{class:'board-header'},node('p',{class:'board-kicker',text:words('ЛИЧНЫЙ АРХИВ · ТАИР','PERSONAL ARCHIVE · TAIR')}),heading,sub),node('div',{class:'board-tools'},refresh,owner,archive)),status,panel,list);
  dialog.append(close,board);document.body.append(dialog);
  const openButton=node('button',{type:'button',class:'board-invitation','aria-haspopup':'dialog',onClick:open},node('span',{class:'board-invitation__pin','aria-hidden':'true'}),node('span',{class:'board-invitation__title',text:words('ДОСКА ОБЪЯВЛЕНИЙ','NOTICEBOARD')}),node('span',{class:'board-invitation__description',text:words('Заметки и обновления Таира · открыть','Tair’s notes and updates · open')}));
  document.querySelector('.desk-dispatches').append(openButton);
  async function request(path,options={},token=session){
    if(path.startsWith('/api/admin/')&&!canUsePrivateActions())throw Error(words('Откройте сайт напрямую.','Open the site directly.'));
    if(token && token===session && expireSession())throw Error(words('Сессия истекла.','Session expired.'));
    const headers=new Headers(options.headers);if(token)headers.set('Authorization','Bearer '+token);
    let r;try{r=await fetch(API+path,{...options,headers,credentials:'omit',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(25000)});}catch{throw Error(words('Нет связи с приёмной. Проверьте интернет и повторите позже.','Could not reach the reception. Check your connection and try later.'));}
    const data=await r.json().catch(()=>({}));if(!r.ok){if(r.status===401&&session&&token===session){clearOwnerState();if(dialog.open)void loadPosts();}throw Object.assign(Error(data.message||words('Сервис временно недоступен. Повторите позже.','Service unavailable. Try again later.')),{status:r.status});}return data;
  }
  function message(text){status.textContent=text;}
  async function loadPosts(){
    const revision=++listRevision,token=session;
    refresh.disabled=true;message(words('Собираем свежий выпуск…','Collecting the latest notices…'));
    try{
      const data=await request(token?'/api/admin/posts':'/api/board',{},token);
      if(revision!==listRevision||token!==session||!dialog.open)return;
      posts=data.posts;render();message(session?words('Кабинет открыт. Черновики видны только вам.','Owner desk open. Drafts are visible only to you.'):posts.length?words('Свежие записи владельца.','Latest notices from the owner.'):words('Пока ни одного объявления. Первый лист появится здесь.','No notices yet. The first sheet will appear here.'));
    }catch(e){if(revision===listRevision)message(e.message);}finally{if(revision===listRevision)refresh.disabled=false;}
  }
  function render(){
    stopViews.forEach(stop=>stop());stopViews=[];releaseReactions(list);
    list.replaceChildren();
    const visible=posts.filter(p=>session?Boolean(p.deleted)===showArchive:true);
    if(!visible.length){list.append(node('article',{class:'board-empty'},node('span',{'aria-hidden':'true',class:'board-empty__icon'}),node('h3',{text:showArchive?words('АРХИВ ПУСТ','ARCHIVE IS EMPTY'):words('МЕСТО ДЛЯ НОВЫХ ИСТОРИЙ','ROOM FOR NEW STORIES')}),node('p',{text:showArchive?words('Здесь можно восстановить снятые с доски записи.','Notices removed from the board can be restored here.'):words('Доска готова. Таир может приколоть сюда запись, фотографию или файл.','The board is ready for Tair’s notes, pictures and files.')})));return;}
    for(const p of visible){
      const card=node('article',{class:'board-post'+(p.pinned?' is-pinned':'')});
      card.append(node('span',{class:'board-post__pin','aria-hidden':'true'}),node('p',{class:'board-post__meta',text:(session&&!p.published?words('ЧЕРНОВИК · ','DRAFT · '):p.pinned?words('ЗАКРЕПЛЕНО · ','PINNED · '):'')+new Intl.DateTimeFormat(getLocale(),{dateStyle:'medium'}).format(new Date(p.created_at))}),node('h3',{text:p.title}),node('p',{class:'board-post__body',text:p.body}));
      const fid=p.fileId||p.file_id;
      if(/^[a-f0-9]{32}$/.test(fid||'')&&(!session||p.published)){
        const href=API+'/api/board/files/'+fid;
        const image=p.fileMime?.startsWith('image/');
        const a=node('a',{href:image?'/photo/?'+encodeURIComponent(fid):href,target:'_blank',rel:'noopener noreferrer',class:'board-attachment'});
        if(p.fileMime?.startsWith('image/'))a.append(node('img',{src:href,alt:p.title,loading:'lazy',decoding:'async',referrerpolicy:'no-referrer'}));
        if(!image)a.append(node('span',{text:words('Скачать вложение','Download attachment')}));
        card.append(a);
      }else if(fid)card.append(node('p',{text:words('Вложение сохранено. Доступно посетителям после публикации.','Attachment saved. Available to visitors once published.')}));
      if(!p.deleted&&(!session||p.published)){card.append(createReaction('post:'+p.id));stopViews.push(observeView('post:'+p.id,card));}
      if(session){const controls=p.deleted?node('div',{class:'board-post__tools'},node('button',{type:'button',class:'board-tool',text:words('Восстановить как черновик','Restore as draft'),onClick:async()=>{try{await request('/api/admin/posts/'+p.id+'/restore',{method:'POST'});await loadPosts();}catch(e){message(e.message);}}})):node('div',{class:'board-post__tools'},node('button',{type:'button',class:'board-tool',text:words('Изменить','Edit'),onClick:()=>edit(p)}),node('button',{type:'button',class:'board-tool board-tool--danger',text:words('Убрать в архив…','Archive…'),onClick:()=>confirmDelete(p,card)}));card.append(controls);}
      if(session&&p.deleted)card.append(node('button',{type:'button',class:'board-tool board-tool--danger',text:words('Удалить навсегда…','Delete permanently…'),onClick:()=>{
        if(card.querySelector('.board-confirm'))return;
        const box=node('div',{class:'board-confirm'},node('p',{text:words('Запись и неиспользуемое вложение будут удалены навсегда. Восстановить их нельзя.','This notice and its unused attachment will be deleted permanently. This cannot be undone.')}),node('button',{type:'button',class:'board-tool board-tool--danger',text:words('Подтверждаю удаление навсегда','Confirm permanent deletion'),onClick:async()=>{try{await request('/api/admin/posts/'+p.id+'/purge',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:p.id})});await loadPosts();}catch(e){message(e.message);}}}),node('button',{type:'button',class:'board-tool',text:words('Отмена','Cancel'),onClick:()=>box.remove()}));card.append(box);
      }}));
      list.append(card);
    }
  }
  function confirmDelete(p,card){
    if(card.querySelector('.board-confirm'))return;
    const box=node('div',{class:'board-confirm'},node('p',{text:words('Снять запись с доски? Её можно будет восстановить из архива.','Remove this notice from the board? You can restore it from the archive.')}),node('button',{type:'button',class:'board-tool board-tool--danger',text:words('Да, в архив','Yes, archive'),onClick:async()=>{try{await request('/api/admin/posts/'+p.id,{method:'DELETE'});if(editing===p.id)resetEditor();audio.play('paper');await loadPosts();}catch(e){message(e.message);}}}),node('button',{type:'button',class:'board-tool',text:words('Отмена','Cancel'),onClick:()=>box.remove()}));card.append(box);
  }
  function setPanelOpen(open){panel.hidden=!open;owner.setAttribute('aria-expanded',String(open));if(!open)musicShelf?.stop();}
  function edit(p){editing=p.id;fileId=p.file_id||p.fileId||null;title.value=p.title;body.value=p.body;published.checked=Boolean(p.published);pinned.checked=Boolean(p.pinned);file.value='';fileStatus.textContent=fileId?words('Вложение сохранено','Attachment saved'):words('Без вложения','No attachment');editorTitle.textContent=words('ИЗМЕНИТЬ ЗАПИСЬ','EDIT NOTICE');setPanelOpen(true);form.scrollIntoView({block:'start'});title.focus({preventScroll:true});}
  function resetEditor(){editing=null;fileId=null;form.reset();fileStatus.textContent='';editorTitle.textContent=words('НОВАЯ ЗАПИСЬ','NEW NOTICE');}
  function expireSession(){
    if(!session||Date.now()<sessionDeadline)return false;
    clearOwnerState();
    if(dialog.open)void loadPosts();
    return true;
  }
  function clearOwnerState(event){
    sessionDeadline=0;clearTimeout(expiryTimer);receipt.hidden=true;receipt.textContent='';
    loginRevision++;listRevision++;
    session='';login=null;clearTimeout(pollTimer);posts=[];showArchive=false;
    musicShelf?.stop({resume:event?.type!=='pagehide'});
    musicShelf?.element.remove();
    musicShelf=undefined;
    stopViews.forEach(stop=>stop());stopViews=[];releaseReactions(list);list.replaceChildren();
    archive.hidden=true;archive.textContent=words('Архив записей','Archived notices');
    form.hidden=true;loginBox.hidden=false;busy=false;submit.disabled=false;loginButton.disabled=false;
    loginStatus.textContent='';telegram.hidden=true;telegram.removeAttribute('href');check.hidden=true;
    owner.textContent=words('Вход владельца','Owner sign-in');setPanelOpen(false);resetEditor();message('');
  }
  async function startLogin(){
    if(busy)return;busy=true;loginButton.disabled=true;clearTimeout(pollTimer);telegram.hidden=true;check.hidden=true;loginStatus.textContent=words('Готовим новый пропуск…','Preparing a new pass…');
    const revision=++loginRevision;
    try{
      const pass=await request('/api/admin/login',{method:'POST'},'');
      if(revision!==loginRevision)return;
      if(!/^[a-f0-9]{64}$/.test(pass.requestToken)||!/^[A-F0-9]{6}$/.test(pass.confirmationCode))throw Error(words('Неверный пропуск.','Invalid pass.'));
      telegram.href=telegramPass(pass,'admin');
      login={requestToken:pass.requestToken,deadline:Date.now()+pass.expiresIn*1000};
      loginStatus.textContent=words('Сверьте код в боте: ','Match this code in the bot: ')+pass.confirmationCode;
      telegram.hidden=false;check.hidden=false;check.disabled=false;pollTimer=setTimeout(checkLogin,5000);
    }catch(e){if(revision===loginRevision){loginStatus.textContent=e.message;loginButton.disabled=false;}}finally{if(revision===loginRevision)busy=false;}
  }
  async function checkLogin(){
    if(!login||busy)return;clearTimeout(pollTimer);
    if(Date.now()>login.deadline){loginStatus.textContent=words('Пропуск истёк. Получите новый.','Pass expired. Request a new one.');login=null;loginButton.disabled=false;telegram.hidden=true;telegram.removeAttribute('href');check.hidden=true;return;}
    if(document.hidden||!dialog.open)return;
    busy=true;check.disabled=true;
    const revision=loginRevision;
    try{const data=await request('/api/admin/login/status',{},login.requestToken);if(revision!==loginRevision)return;if(data.status==='approved'){
      if(!/^[a-f0-9]{64}$/.test(data.sessionToken)||!Number.isSafeInteger(data.expiresIn)||data.expiresIn<=0)throw Error(words('Неверный пропуск.','Invalid pass.'));
      const lifetime=Math.min(data.expiresIn,28800)*1000;
      sessionDeadline=Date.now()+lifetime;expiryTimer=setTimeout(expireSession,lifetime);
      session=data.sessionToken;login=null;loginBox.hidden=true;form.hidden=false;archive.hidden=false;
      telegram.removeAttribute('href');telegram.hidden=true;loginStatus.textContent='';
      owner.textContent=words('Кабинет владельца','Owner desk');
      if(music){musicShelf=createOwnerMusic(music);form.before(musicShelf.element);}
      resetEditor();audio.play('linkVerified');await loadPosts();return;
    }}catch(e){if(revision===loginRevision){loginStatus.textContent=e.message;if(e.status===401){login=null;loginButton.disabled=false;telegram.hidden=true;telegram.removeAttribute('href');check.hidden=true;}}}
    finally{if(revision===loginRevision){busy=false;check.disabled=false;if(login&&dialog.open&&!document.hidden)pollTimer=setTimeout(checkLogin,5000);}}
  }
  async function logout(){
    const token=session;clearOwnerState();owner.focus();
    const reload=loadPosts();
    try{await request('/api/admin/logout',{method:'POST'},token);}
    catch(e){
      if(e.status!==401){
        await reload;
        if(!session)message(words('Кабинет закрыт на устройстве. Сервер не подтвердил выход. Завершите все входы через бота.','Signed out on this device. Server sign-out unconfirmed. Revoke all sessions in the bot.'));
      }
    }
    await reload;
  }
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(busy||!session)return;
    if(!body.value.trim()&&!file.files[0]&&!fileId){message(words('Добавьте текст или вложение.','Add text or an attachment.'));return;}
    const token=session,postPath='/api/admin/posts'+(editing?'/'+editing:''),method=editing?'PUT':'POST';
    const draft={title:title.value.trim(),body:body.value.trim(),published:published.checked,pinned:pinned.checked,fileId};
    feedback(words('Готовим запись…','Preparing notice…'));audio.play('transmit');busy=true;submit.disabled=true;message(words('Регистрируем запись…','Registering the notice…'));
    try{
      if(file.files[0]){
        let upload=file.files[0];
        if(upload.type.startsWith('image/') || /\.(jpe?g|png|webp|heic|heif|avif)$/i.test(upload.name))upload=await cleanImage(upload);
        if(upload.size>6*1024*1024)throw Error(words('Максимум 6 МБ на файл.','Maximum file size is 6 MB.'));
        feedback(words('Загружаем вложение…','Uploading attachment…'));
        if(session!==token)return;
        // A raw body carries no filename. Do not put local names in URLs or server logs.
        const saved=await request('/api/admin/uploads',{method:'POST',headers:{'Content-Type':upload.type||'application/zip'},body:upload},token);
        if(session!==token)return;
        draft.fileId=saved.id;fileId=saved.id;file.value='';fileStatus.textContent=words('Вложение сохранено','Attachment saved');
      }
      await request(postPath,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(draft)},token);
      if(session!==token)return;
      feedback(draft.published?words('✓ ОПУБЛИКОВАНО','✓ PUBLISHED'):words('✓ ЧЕРНОВИК СОХРАНЁН','✓ DRAFT SAVED'));
      audio.play(draft.published?'approve':'stamp');
      if(!matchMedia('(prefers-reduced-motion: reduce)').matches)receipt.animate?.([{opacity:.4,transform:'scale(.96)'},{opacity:1,transform:'scale(1)'}],{duration:300});
      form.classList.add('is-filed');setTimeout(()=>form.classList.remove('is-filed'),600);resetEditor();await loadPosts();if(session===token)message(words('ЗАПИСЬ СОХРАНЕНА. Печать поставлена.','NOTICE SAVED. Stamped and filed.'));
    }catch(e){if(session===token){feedback(e.message);message(e.message);audio.play('deny');}}finally{if(session===token){busy=false;submit.disabled=false;}}
  });
  async function cleanImage(input){
    const url=URL.createObjectURL(input);
    try{
      const image=new Image();
      image.src=url;
      try{await image.decode();}catch{throw Error(words('Телефон не смог прочитать фото. Выберите JPEG или PNG.','Could not read this photo. Choose a JPEG or PNG.'));}
      const ratio=Math.min(1,2048/Math.max(image.naturalWidth,image.naturalHeight));
      const canvas=document.createElement('canvas');
      canvas.width=Math.max(1,Math.round(image.naturalWidth*ratio));
      canvas.height=Math.max(1,Math.round(image.naturalHeight*ratio));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='#fff';
      ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
      const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.87));
      if(!blob)throw Error(words('Не удалось подготовить фото.','Could not prepare photo.'));
      return blob;
    }finally{URL.revokeObjectURL(url);}
  }
  function open(){expireSession();opener=document.activeElement;dialog.showModal();board.scrollTop=0;audio.play('paper');loadPosts();if(login)checkLogin();}
  dialog.addEventListener('close',()=>{musicShelf?.stop();listRevision++;clearTimeout(pollTimer);audio.play('documentClose');stopViews.forEach(stop=>stop());stopViews=[];opener?.focus({preventScroll:true});});
  // User gestures only: background authentication polling stays quiet.
  board.addEventListener('click',event=>{
    const control=event.target.closest('button,a');
    if(!control||control.disabled||control.closest('.social-controls')||control.type==='submit')return;
    const sound=control===owner?(panel.hidden?'noteUnfold':'noteFold'):control===refresh?'paper':control===loginButton||control===telegram?'transmit':'tick';
    audio.play(sound,{gain:.65});
  },true);
  form.addEventListener('change',event=>{if(event.target.matches('input[type=checkbox],input[type=file]'))audio.play(event.target.type==='file'?'paper':'tick',{gain:.5});});
  form.addEventListener('keydown',event=>{if(event.target.matches('textarea,input:not([type=checkbox]):not([type=file])')&&!event.ctrlKey&&!event.metaKey&&(event.key.length===1||event.key==='Backspace'))audio.play('key',{gain:.35});});
  document.addEventListener('visibilitychange' ,()=>{
    if(document.hidden)musicShelf?.stop();
    else if(!expireSession()&&login&&dialog.open)checkLogin();
  });
  window.addEventListener('pagehide',clearOwnerState);
  window.addEventListener('pageshow',event=>{if(event.persisted&&dialog.open)void loadPosts();});
  return {open};
}
