/* Smell Yeah! ERP — boot */
{
const SY = window.SY, UI = SY.UI;
SY.session = SY.U.store.get('session');
SY.onChange(() => {
  // keep a signed-in user's name/role fresh if edited in Settings
  if (SY.session?.staff && SY.state.staff[SY.session.staff.id]) { const s = SY.state.staff[SY.session.staff.id]; SY.session.staff.name = s.name; SY.session.staff.role = s.role; }
  if (!SY.session && !SY.staffLogin && document.querySelector('.cust-top')) UI.refresh();
  else if (!SY.session) {
    const phase = [!!SY.db, SY.status.ready, Object.keys(SY.state.items).length > 0, Object.keys(SY.state.staff).length, SY.status.slow].join();
    if (phase !== SY._loginPhase || !document.querySelector('.login')) { SY._loginPhase = phase; UI.render(); }
  } else if (!document.querySelector('.app, .cust-top')) UI.render(); else UI.refresh();
});
UI.render();
SY.connect().then(() => UI.render());
}
