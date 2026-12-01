import {test,expect} from '@playwright/test';

const origin='http://127.0.0.1:4181';
const png=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a6GQAAAAASUVORK5CYII=','base64');
async function login(page,email='aarav.mehta@example.in',password='password123') {
  await page.goto('/login');await page.locator('#login-email').fill(email);await page.locator('#login-password').fill(password);
  await page.locator('form').getByRole('button',{name:'Sign in',exact:true}).click();await expect(page).toHaveURL(/dashboard/);
}
async function api(page,method,path,data) {
  const response=await page.request.fetch(`/api${path}`,{method,data,headers:{Origin:origin}});
  expect(response.ok(),await response.text()).toBeTruthy();return response.json();
}
async function images(context) {
  await context.route('https://res.cloudinary.com/synthetic-profile-photos/**',route=>route.fulfill({contentType:'image/png',body:png}));
}
async function savePhoto(page,role='client') {
  await page.goto(`/dashboard/${role}/profile`);const section=page.getByRole('region',{name:'Profile photo',exact:true});
  await section.getByLabel('Choose profile photo').setInputFiles({name:'synthetic-photo.png',mimeType:'image/png',buffer:png});
  await expect(section.getByRole('img',{name:'Selected photo preview'}).locator('img')).toHaveAttribute('src',/^blob:/);
  await section.getByRole('button',{name:'Save photo',exact:true}).click();await expect(section.getByRole('status')).toContainText('Profile photo updated.');
  const src=(await api(page,'GET','/me')).user.profilePhotoUrl;
  await expect(page.getByRole('button',{name:'Open profile menu',exact:true}).locator('img')).toHaveAttribute('src',src);
  expect(await section.locator('img').evaluate(image=>image.complete&&image.naturalWidth>0)).toBe(true);
  return src;
}

test('client and expert photos persist, appear in shared views, and support replacement and removal',async({page,browser})=>{
  test.setTimeout(90000);const errors=[];page.on('pageerror',error=>errors.push(error.message));await images(page.context());
  const context=await browser.newContext();await images(context);const expert=await context.newPage();expert.on('pageerror',error=>errors.push(error.message));
  let connection;
  try {
    await login(page);const clientPhoto=await savePhoto(page);await page.reload();
    await expect(page.getByRole('button',{name:'Open profile menu'}).locator('img')).toHaveAttribute('src',clientPhoto);
    await page.screenshot({path:'/private/tmp/saraldocs-profile-photo-desktop.png',fullPage:true});
    await api(page,'POST','/auth/logout',{});await login(page);expect((await api(page,'GET','/me')).user.profilePhotoUrl).toBe(clientPhoto);
    await login(expert,'student@synthetic.invalid','Synthetic-password-123');const expertPhoto=await savePhoto(expert,'expert');
    const directory=await api(page,'GET','/experts'),person=directory.find(item=>item.name==='Synthetic Expert');expect(person.profilePhotoUrl).toBe(expertPhoto);
    await page.goto('/experts');await expect(page.locator(`img[src="${expertPhoto}"]`)).toBeVisible();
    const draft=await api(page,'POST','/drafts',{templateId:1}),detail=await api(page,'GET',`/drafts/${draft.id}`);
    const values={effective_date:'2026-12-01',client_name:'Synthetic Photo Client',freelancer_name:'Synthetic Photo Freelancer',fee_amount:'80000',payment_days:'30',notice_days:'14',scope_description:'Synthetic photo workflow',deliverables:'Synthetic output',governing_law:'Maharashtra',arbitration_city:'Pune'};
    await api(page,'PUT',`/drafts/${draft.id}/values`,{values:detail.template.fields.filter(field=>Object.hasOwn(values,field.fieldKey)).map(field=>({fieldId:field.id,value:values[field.fieldKey]}))});
    await api(page,'POST',`/drafts/${draft.id}/generate`,{});
    const review=await api(page,'POST','/review-requests',{draftId:draft.id,versionNo:1,reviewerId:person.reviewerId,description:'Check this synthetic photo workflow.'});
    await expert.goto(`/reviews/${review.id}`);await expert.getByRole('button',{name:'Accept assignment',exact:true}).click();
    await page.goto(`/reviews/${review.id}`);await expect(page.locator(`img[src="${expertPhoto}"]`).first()).toBeVisible();
    const savedReview=await api(page,'GET',`/review-requests/${review.id}`);expect(JSON.stringify(savedReview)).toContain(expertPhoto);expect(JSON.stringify(savedReview)).toContain(clientPhoto);
    connection=(await api(page,'GET',`/drafts/${draft.id}/collaboration`)).current;
    expect(connection.expertProfilePhotoUrl).toBe(expertPhoto);
    await page.goto(`/consultations?chat=${connection.chatId}`);await page.getByLabel('Your reply',{exact:true}).fill('Synthetic client photo message.');await page.getByRole('button',{name:'Send reply',exact:true}).click();
    await expert.goto(`/consultations?chat=${connection.chatId}`);await expect(expert.getByRole('log',{name:'Conversation messages'})).toContainText('Synthetic client photo message.');
    await expect(expert.locator(`img[src="${clientPhoto}"]`).first()).toBeVisible();
    const conversation=(await api(expert,'GET','/consultations')).find(item=>item.id===connection.chatId);expect(conversation.clientProfilePhotoUrl).toBe(clientPhoto);expect(conversation.messages.at(-1).senderProfilePhotoUrl).toBe(clientPhoto);
    const replaced=await savePhoto(page);expect(replaced).not.toBe(clientPhoto);
    await page.reload();await expect(page.getByRole('button',{name:'Open profile menu'}).locator('img')).toHaveAttribute('src',replaced);
    const section=page.getByRole('region',{name:'Profile photo'});await section.getByRole('button',{name:'Remove photo',exact:true}).click();await expect(section.getByRole('status')).toContainText('Profile photo removed.');
    await expect(page.getByRole('button',{name:'Open profile menu'}).locator('img')).toHaveCount(0);await page.reload();expect((await api(page,'GET','/me')).user.profilePhotoUrl).toBeNull();
    await page.setViewportSize({width:390,height:844});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
    await page.screenshot({path:'/private/tmp/saraldocs-profile-photo-mobile.png',fullPage:true});
    expect(errors).toEqual([]);
  } finally {
    if(connection){const current=(await api(page,'GET',`/drafts/${connection.draftId}/collaboration`)).current;await api(page,'POST',`/collaborations/${current.id}/actions`,{action:'close',expectedRevision:current.revision,confirm:true});}
    for(const tab of [page,expert])await tab.request.delete('/api/me/photo',{headers:{Origin:origin}});
    await context.close();
  }
});

test('photos can be previewed before Cloudinary is connected, while saving stays disabled',async({page})=>{
  let uploads=0;
  await page.route('**/api/me/photo',route=>{
    if(route.request().method()==='GET')return route.fulfill({contentType:'application/json',body:JSON.stringify({configured:false,maxBytes:5*1024*1024,mimeTypes:['image/jpeg','image/png','image/webp']})});
    if(route.request().method()==='PUT')uploads++;return route.continue();
  });
  await login(page);await page.goto('/dashboard/client/profile');const section=page.getByRole('region',{name:'Profile photo'});
  await expect(section).toContainText('Photo uploads will be available when photo storage is connected.');
  await section.getByLabel('Choose profile photo').setInputFiles({name:'synthetic-photo.png',mimeType:'image/png',buffer:png});
  await expect(section.getByRole('img',{name:'Selected photo preview'}).locator('img')).toHaveAttribute('src',/^blob:/);
  await expect(section.getByRole('button',{name:'Save photo',exact:true})).toBeDisabled();
  await section.getByRole('button',{name:'Cancel',exact:true}).click();await expect(section.getByRole('img',{name:'Selected photo preview'})).toHaveCount(0);expect(uploads).toBe(0);
});

test('admin has no photo controls; unsupported files and storage failures leave the saved photo unchanged',async({page})=>{
  await images(page.context());await login(page);await page.goto('/dashboard/client/profile');
  const section=page.getByRole('region',{name:'Profile photo'}),input=section.getByLabel('Choose profile photo');
  await input.setInputFiles({name:'unsupported.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')});await expect(section.getByRole('alert')).toContainText('JPEG, PNG or WebP');await expect(section.getByRole('button',{name:'Save photo',exact:true})).toHaveCount(0);
  await input.setInputFiles({name:'large.png',mimeType:'image/png',buffer:Buffer.alloc(5*1024*1024+1)});await expect(section.getByRole('alert')).toContainText('smaller than 5 MB');
  await page.route('**/api/me/photo',route=>route.request().method()==='PUT'?route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'Photo storage is temporarily unavailable.'})}):route.continue());
  await input.setInputFiles({name:'synthetic-photo.png',mimeType:'image/png',buffer:png});await section.getByRole('button',{name:'Save photo',exact:true}).click();await expect(section.getByRole('alert')).toContainText('temporarily unavailable');expect((await api(page,'GET','/me')).user.profilePhotoUrl).toBeNull();
  await api(page,'POST','/auth/logout',{});await login(page,'admin@saraldocs.in');await page.goto('/dashboard/admin/profile');await expect(page.getByRole('region',{name:'Profile photo'})).toHaveCount(0);
  for(const method of ['GET','PUT','DELETE']){const result=await page.request.fetch('/api/me/photo',{method,headers:{Origin:origin},...(method==='PUT'?{data:{image:`data:image/png;base64,${png.toString('base64')}`}}:{})});expect(result.status()).toBe(403);}
});
