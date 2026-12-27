/* Premium experience controller: preserves the original DOM and Supabase-backed state. */
(() => {
  'use strict';
  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const SQL = `-- Exact metadata registry + RLS excerpt from docs/user-api-keys.sql
create table if not exists public.user_api_keys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider_id text not null check (provider_id ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  key_type text not null check (key_type in ('text','service','oauth')),
  vault_secret_id uuid not null,
  masked_key text not null default '••••',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_api_keys_owner_provider_unique unique (owner_id, provider_id)
);
comment on table public.user_api_keys is 'Per-user API credential registry. Secret values live only in Supabase Vault; this table stores Vault references and masked metadata.';

alter table public.user_api_keys enable row level security;
drop policy if exists "Users can view their own API key metadata" on public.user_api_keys;
create policy "Users can view their own API key metadata"
  on public.user_api_keys for select to authenticated
  using ((select auth.uid()) = owner_id);

revoke all on table public.user_api_keys from anon, authenticated;
grant select on table public.user_api_keys to authenticated;
grant all on table public.user_api_keys to service_role;

-- Secret values remain encrypted in Supabase Vault.
-- The browser receives masked metadata only; server-side Edge Functions write credentials.`;
  let activeMode = 'premium';
  let activeShell, classicShell, premiumShell, themeLink;
  let holdTimer = 0, holdCard = null, contextTarget = null, holdStart = null;
  let swipeStart = null;
  const workspacePages = ['studio','review','channels','vault'];

  function wrapOriginalDOM() {
    if ($('premium-ui-shell') || $('classic-ui-shell')) return;
    const body = document.body;
    classicShell = document.createElement('div');
    classicShell.id = 'classic-ui-shell';
    classicShell.style.display = 'none';
    premiumShell = document.createElement('div');
    premiumShell.id = 'premium-ui-shell';
    const original = Array.from(body.childNodes).filter(node => !(node.nodeType === 1 && node.tagName === 'SCRIPT'));
    body.insertBefore(classicShell, body.firstChild);
    body.insertBefore(premiumShell, classicShell.nextSibling);
    original.forEach(node => premiumShell.appendChild(node));
    activeShell = premiumShell;
    themeLink = document.createElement('link');
    themeLink.id = 'ultra-premium-theme';
    themeLink.rel = 'stylesheet';
    themeLink.href = './assets/css/ultra-premium-theme.css?v=2';
    document.head.appendChild(themeLink);
    body.classList.add('premium-active');
  }

  function currentPage() {
    const active = document.querySelector('#premium-ui-shell .nav [data-page].active, #classic-ui-shell .nav [data-page].active');
    if (active?.dataset.page) return active.dataset.page;
    const section = document.querySelector('#premium-ui-shell .section.active, #classic-ui-shell .section.active');
    const pageMap = { 'page-overview':'studio','page-ideas':'studio','page-scripts':'studio','page-production':'studio','page-studio':'studio','page-approval':'review','page-calendar':'review','page-social':'channels','page-vault':'vault','page-connections':'vault','page-settings':'vault','page-account':'vault' };
    return pageMap[section?.id] || 'studio';
  }
  function pushOverlay(kind) {
    try { history.pushState({ ...(history.state || {}), cmOverlay: kind, contentManagerPage: currentPage() }, '', location.href); } catch (_) {}
  }
  function closeQuickMenu() {
    const menu = $('quick-hold-menu');
    if (menu) menu.classList.remove('is-open');
    if (holdCard) holdCard.classList.remove('long-press-active');
    holdCard = null; contextTarget = null;
  }
  function switchMode(mode) {
    if (!['premium','classic'].includes(mode) || mode === activeMode) return;
    const next = mode === 'premium' ? premiumShell : classicShell;
    const old = activeShell;
    while (old.firstChild) next.appendChild(old.firstChild);
    old.style.display = 'none';
    next.style.display = 'block';
    activeShell = next;
    activeMode = mode;
    themeLink.disabled = mode !== 'premium';
    document.body.classList.toggle('premium-active', mode === 'premium');
    closeQuickMenu();
    syncModeButtons();
    if (mode === 'premium') {
      decorateTracks();
      hidePremiumClutter();
    }
    window.dispatchEvent(new CustomEvent('cm:ui-mode-changed', { detail: { mode } }));
  }
  function syncModeButtons() {
    document.querySelectorAll('.ui-mode-switch').forEach(button => {
      button.innerHTML = activeMode === 'premium'
        ? '<span>UI Mode: ✨ Premium</span><small>Switch to Classic</small>'
        : '<span>UI Mode: Classic</span><small>Switch to ✨ Premium</small>';
      button.setAttribute('aria-label', 'Switch to ' + (activeMode === 'premium' ? 'Classic' : 'Premium') + ' UI');
    });
  }
  function makeModeButton() {
    const button = document.createElement('button');
    button.type = 'button'; button.className = 'ui-mode-switch';
    button.addEventListener('click', () => switchMode(activeMode === 'premium' ? 'classic' : 'premium'));
    return button;
  }
  function installSwitchers() {
    const side = $('side');
    if (side && !side.querySelector('.ui-mode-switch')) {
      const button = makeModeButton();
      button.style.marginTop = 'auto';
      side.querySelector('.sidefoot')?.appendChild(button);
    }
    const vaultHead = document.querySelector('#page-vault .head');
    if (vaultHead && !vaultHead.querySelector('.ui-mode-switch')) {
      const button = makeModeButton();
      button.style.width = 'auto'; button.style.minWidth = '190px'; button.style.marginTop = '0';
      vaultHead.appendChild(button);
    }
    syncModeButtons();
  }
  function decorateTracks() {
    document.querySelectorAll('#premium-ui-shell .category-grid, #premium-ui-shell .cm-step-index').forEach(el => el.classList.add('slide-track'));
    const index = document.querySelector('#premium-ui-shell .cm-step-index');
    if (index) index.id = 'studio-step-index';
  }
  function hidePremiumClutter() {
    const clutter = /^(research principles|writing framework|storysmith guide|scout checklist|specialist agents)$/i;
    document.querySelectorAll('#premium-ui-shell h3,#premium-ui-shell h4').forEach(heading => {
      if (!clutter.test((heading.textContent || '').trim())) return;
      const card = heading.closest('.card');
      if (card) card.classList.add('premium-clutter');
    });
  }
  function addSqlPanel() {
    const root = $('cmApiVault');
    if (!root || root.querySelector('.sql-panel')) return;
    const details = document.createElement('details');
    details.className = 'sql-panel';
    details.innerHTML = '<summary>Supabase SQL + RLS policy</summary><pre></pre>';
    details.querySelector('pre').textContent = SQL;
    root.appendChild(details);
  }
  function setupQuickMenu() {
    if ($('quick-hold-menu')) return;
    const menu = document.createElement('div');
    menu.id = 'quick-hold-menu';
    menu.setAttribute('role','menu');
    menu.innerHTML = '<button type="button" data-hold-action="copy">Copy</button><button type="button" data-hold-action="refine">AI Refine</button><button type="button" data-hold-action="duplicate">Duplicate</button><button type="button" data-hold-action="delete">Delete</button>';
    activeShell.appendChild(menu);
    menu.addEventListener('click', async event => {
      const button = event.target.closest('[data-hold-action]');
      if (!button || !contextTarget) return;
      const action = button.dataset.holdAction;
      const target = contextTarget;
      closeQuickMenu();
      try { await runQuickAction(action, target); }
      catch (error) { notify(error?.message || 'Action failed.'); }
    });
    document.addEventListener('click', event => {
      if (!event.target.closest('#quick-hold-menu') && !event.target.closest('.long-press-active')) closeQuickMenu();
    });
    document.addEventListener('keydown', event => { if (event.key === 'Escape') closeQuickMenu(); });
  }
  function notify(message) {
    if (typeof window.toast === 'function') window.toast(message);
    else if ($('toast')) { $('toast').textContent = message; $('toast').style.display = 'block'; }
  }
  function cardTarget(card) {
    if (card.matches('.cm-step-card')) {
      const api = window.ContentManagerCreatorStudio;
      return { kind:'step', index:api?.getState?.().active ?? 0, text:card.innerText };
    }
    const ideaList = card.closest('#ideaList');
    const draftList = card.closest('#draftList');
    const button = card.querySelector('[data-idea-action],[data-draft-action]');
    if (ideaList && button) return { kind:'idea', id:button.dataset.id, text:card.innerText };
    if (draftList && button) return { kind:'draft', id:button.dataset.id, text:card.innerText };
    return null;
  }
  function eligibleCard(target) {
    const card = target.closest('#ideaList .idea, #draftList .idea, .cm-step-card');
    if (!card || target.closest('button,input,textarea,select,a,[contenteditable="true"]')) return null;
    return card;
  }
  function installLongPress() {
    document.addEventListener('pointerdown', event => {
      const card = eligibleCard(event.target);
      if (!card) return;
      const target = cardTarget(card);
      if (!target) return;
      clearTimeout(holdTimer);
      holdCard = card;
      holdStart = { x:event.clientX, y:event.clientY };
      holdTimer = window.setTimeout(() => {
        holdTimer = 0; holdStart = null;
        if (!holdCard) return;
        contextTarget = target;
        holdCard.classList.add('long-press-active');
        const menu = $('quick-hold-menu');
        if (menu) {
          if (menu.parentElement !== activeShell) activeShell.appendChild(menu);
          menu.classList.add('is-open');
          pushOverlay('quick-menu');
        }
      }, 500);
    }, { passive:true });
    document.addEventListener('pointermove', event => {
      if (!holdStart || !holdTimer) return;
      if (Math.abs(event.clientX-holdStart.x)>12 || Math.abs(event.clientY-holdStart.y)>12) {
        clearTimeout(holdTimer); holdTimer=0; holdStart=null;
        if (holdCard) holdCard.classList.remove('long-press-active');
        holdCard=null;
      }
    }, {passive:true});
    ['pointerup','pointercancel'].forEach(type => document.addEventListener(type, () => {
      clearTimeout(holdTimer); holdTimer=0; holdStart=null;
      if (holdCard && !$('quick-hold-menu')?.classList.contains('is-open')) {
        holdCard.classList.remove('long-press-active'); holdCard = null;
      }
    }, { passive:true }));
  }
  async function copyText(text) {
    if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
    const area = document.createElement('textarea'); area.value = text; area.style.position='fixed'; area.style.opacity='0';
    activeShell.appendChild(area); area.select(); document.execCommand('copy'); area.remove();
  }
  function dataApi() {
    const api = window.ContentManagerData;
    if (!api?.db || !api?.getUser) throw new Error('Workspace data is not ready. Please sign in again.');
    const db = api.db(), user = api.getUser();
    if (!db || !user) throw new Error('Sign in to manage saved content.');
    return { db, user, api };
  }
  async function runQuickAction(action, target) {
    if (action === 'copy') {
      const value = target.kind === 'step' ? (window.ContentManagerCreatorStudio?.getState?.().steps?.[target.index]?.output || target.text) : target.text;
      await copyText(value || '');
      notify('Copied to clipboard.');
      return;
    }
    if (target.kind === 'step') {
      const api = window.ContentManagerCreatorStudio;
      if (!api) throw new Error('Studio pipeline is not ready.');
      if (action === 'refine') {
        const instruction = prompt('What should AI change in this step?');
        if (!instruction?.trim()) return;
        await api.refineStep(target.index, instruction.trim());
        return;
      }
      if (action === 'duplicate') { await api.duplicateStepAsDraft(target.index); notify('Step duplicated as a draft.'); return; }
      if (action === 'delete') { if (!confirm('Clear this step output?')) return; await api.clearStep(target.index); notify('Step output cleared.'); return; }
    }
    const { db, user, api } = dataApi();
    if (target.kind === 'idea') {
      const { data:item, error } = await db.from('content_ideas').select('*').eq('id',target.id).eq('owner_id',user.id).maybeSingle();
      if (error || !item) throw error || new Error('Idea not found.');
      if (action === 'refine') {
        const instruction = prompt('What should AI improve in this idea?');
        if (!instruction?.trim()) return;
        if (typeof window.runCreatorAI !== 'function') throw new Error('AI service is not ready.');
        notify('AI is refining this idea…');
        const result = await window.runCreatorAI('ideas', 'Refine ONLY this saved creator idea. Keep the original intent. Return a concise improved hook and angle.\nCURRENT IDEA: '+JSON.stringify({title:item.title,hook:item.hook,format:item.format,platform:item.platform})+'\nREQUEST: '+instruction);
        const refined = typeof result === 'string' ? result : (result?.output || JSON.stringify(result));
        const { error:saveError } = await db.from('content_ideas').update({hook:String(refined)}).eq('id',item.id).eq('owner_id',user.id);
        if (saveError) throw saveError;
        await api.refresh(); notify('Idea refined and saved.');
      } else if (action === 'duplicate') {
        const {error} = await db.from('content_ideas').insert({owner_id:user.id,title:String(item.title||'Untitled idea')+' (Copy)',hook:item.hook||'',format:item.format||null,platform:item.platform||[],status:'idea'});
        if (error) throw error; await api.refresh(); notify('Idea duplicated.');
      } else if (action === 'delete') {
        if (!confirm('Delete this saved idea permanently?')) return;
        const {error} = await db.from('content_ideas').delete().eq('id',item.id).eq('owner_id',user.id);
        if (error) throw error; await api.refresh(); notify('Idea deleted.');
      }
      return;
    }
    if (target.kind === 'draft') {
      const { data:item, error } = await db.from('content_items').select('*').eq('id',target.id).eq('owner_id',user.id).maybeSingle();
      if (error || !item) throw error || new Error('Draft not found.');
      if (action === 'refine') {
        const instruction = prompt('What should AI improve in this draft?');
        if (!instruction?.trim()) return;
        if (typeof window.runCreatorAI !== 'function') throw new Error('AI service is not ready.');
        notify('AI is refining this draft…');
        const result = await window.runCreatorAI('script', 'Refine ONLY this existing draft script. Preserve its core idea and language. Return the improved script only.\nTITLE: '+item.title+'\nCURRENT SCRIPT:\n'+item.script+'\nREQUEST: '+instruction);
        const refined = typeof result === 'string' ? result : (result?.output || JSON.stringify(result));
        const {error:saveError} = await db.from('content_items').update({script:String(refined)}).eq('id',item.id).eq('owner_id',user.id);
        if (saveError) throw saveError; await api.refresh(); notify('Draft refined and saved.');
      } else if (action === 'duplicate') {
        const {error} = await db.from('content_items').insert({owner_id:user.id,title:String(item.title||'Untitled draft')+' (Copy)',script:item.script||'',caption:item.caption||'',platforms:item.platforms||[],language:item.language||'Hinglish',status:'draft',production_pack:item.production_pack||null,quality_report:item.quality_report||null,compliance_notes:item.compliance_notes||{}});
        if (error) throw error; await api.refresh(); notify('Draft duplicated.');
      } else if (action === 'delete') {
        if (!confirm('Delete this draft permanently?')) return;
        const {error} = await db.from('content_items').delete().eq('id',item.id).eq('owner_id',user.id);
        if (error) throw error; await api.refresh(); notify('Draft deleted.');
      }
    }
  }
  function installWorkspaceSwipe() {
    const main = document.querySelector('#premium-ui-shell .main');
    if (!main) return;
    main.addEventListener('touchstart', event => {
      const t = event.touches[0];
      const nested = event.target.closest('.slide-track,.cm-step-index,.cm-step-card,.category-grid,.platforms,.soundgrid,input,textarea,select,button,a,[contenteditable="true"]');
      swipeStart = nested ? null : {x:t.clientX,y:t.clientY};
    }, {passive:true});
    main.addEventListener('touchend', event => {
      if (!swipeStart) return;
      const t = event.changedTouches[0], dx=t.clientX-swipeStart.x, dy=t.clientY-swipeStart.y;
      swipeStart = null;
      if (Math.abs(dx) <= 65 || Math.abs(dx) <= Math.abs(dy)*1.35) return;
      const current = currentPage();
      const index = workspacePages.indexOf(current);
      if (index < 0) return;
      const next = Math.max(0,Math.min(workspacePages.length-1,index+(dx<0?1:-1)));
      if (next !== index && typeof window.navigate === 'function') {
        window.navigate(workspacePages[next]);
        const page = document.querySelector('#premium-ui-shell .section.active');
        page?.classList.remove('view-slide-enter'); void page?.offsetWidth; page?.classList.add('view-slide-enter');
      }
    }, {passive:true});
  }
  function installHistorySafety() {
    try { history.replaceState({ ...(history.state || {}), cmAppGuard:true, contentManagerPage:currentPage() }, '', location.href); } catch (_) {}
    const hamb = $('hamb');
    hamb?.addEventListener('click', () => { if ($('side')?.classList.contains('open')) pushOverlay('sidebar'); });
    $('accountChip')?.addEventListener('click', () => { if ($('accountMenu')?.classList.contains('open')) pushOverlay('account'); });
    window.addEventListener('popstate', event => {
      const menu = $('quick-hold-menu');
      const sideOpen = $('side')?.classList.contains('open');
      const accountOpen = $('accountMenu')?.classList.contains('open');
      if (menu?.classList.contains('is-open') || sideOpen || accountOpen || event.state?.cmOverlay) {
        closeQuickMenu();
        $('accountMenu')?.classList.remove('open');
        $('accountChip')?.setAttribute('aria-expanded','false');
        $('side')?.classList.remove('open');
        $('sideBackdrop')?.classList.remove('open');
        document.body.classList.remove('sidebar-open');
        return;
      }
      if (Number.isInteger(event.state?.cmStepIndex)) {
        window.ContentManagerCreatorStudio?.goToStep?.(event.state.cmStepIndex,{history:false});
        return;
      }
      if (!event.state?.contentManagerPage && !event.state?.cmAppGuard) {
        try { history.pushState({cmAppGuard:true,contentManagerPage:currentPage()},'',location.href); } catch (_) {}
      }
    });
  }
  function init() {
    wrapOriginalDOM();
    installSwitchers();
    decorateTracks();
    hidePremiumClutter();
    addSqlPanel();
    setupQuickMenu();
    installLongPress();
    installWorkspaceSwipe();
    installHistorySafety();
    const observer = new MutationObserver(() => {
      if (activeMode === 'premium') { installSwitchers(); decorateTracks(); hidePremiumClutter(); addSqlPanel(); }
    });
    observer.observe(premiumShell, {childList:true,subtree:true});
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();