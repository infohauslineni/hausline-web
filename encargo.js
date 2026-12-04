// ============================================================
//  ENCARGO DESDE LA WEB  →  crea una SOLICITUD en el tracking
//  El cliente elige envío (estándar/rápido) y forma de pago
//  (total o abono 50%), ve el total y el monto a pagar ahora,
//  se crea un SOL-#### en Supabase y se muestran las cuentas
//  para transferir + botón de WhatsApp para el comprobante.
//  No cobra en línea: todo es por transferencia.
// ============================================================
(function(){
  "use strict";

  function inyectarEstilos(){
    if(document.getElementById("enc-css")) return;
    const s = document.createElement("style");
    s.id = "enc-css";
    s.textContent = `
      .enc-fondo{position:fixed;inset:0;z-index:9999;display:none;background:rgba(20,17,14,.42);backdrop-filter:blur(4px);align-items:flex-end;justify-content:center;}
      .enc-fondo.activo{display:flex;}
      @media(min-width:640px){.enc-fondo{align-items:center;}}
      .enc-card{width:100%;max-width:460px;max-height:min(92vh, 100%);overflow-y:auto;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;background:#FFFFFF;border:1px solid #E7E3DC;border-radius:20px 20px 0 0;padding:20px;color:#171310;font-family:inherit;animation:enc-up .28s ease;}
      @media(min-width:640px){.enc-card{border-radius:20px;}}
      @keyframes enc-up{from{transform:translateY(24px);opacity:0}to{transform:none;opacity:1}}
      .enc-top{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;}
      .enc-top h3{font-size:18px;font-weight:800;margin:0;letter-spacing:-.01em;}
      .enc-x{width:34px;height:34px;border-radius:10px;border:1px solid #DDD8D0;background:none;color:#4A443C;font-size:19px;line-height:1;cursor:pointer;flex:none;}
      .enc-prod{display:flex;gap:12px;align-items:center;margin-top:16px;padding:12px;border:1px solid #E7E3DC;border-radius:12px;background:#F6F4F0;}
      .enc-prod img{width:52px;height:52px;border-radius:10px;object-fit:cover;flex:none;background:#EFEDE8;}
      .enc-prod .nm{font-weight:700;font-size:14px;line-height:1.25;}
      .enc-prod .mt{font-size:12px;color:#8B857B;margin-top:2px;}
      .enc-f{margin-top:14px;}
      .enc-f label{display:block;font-size:12px;font-weight:600;color:#4A443C;margin-bottom:5px;}
      .enc-f input,.enc-f select{width:100%;box-sizing:border-box;background:#F6F4F0;border:1px solid #E7E3DC;border-radius:10px;padding:11px 12px;color:#171310;font-size:15px;font-family:inherit;outline:none;}
      .enc-f select{appearance:none;-webkit-appearance:none;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='8' viewBox='0 0 12 8'%3E%3Cpath fill='%238a938d' d='M6 8 0 0h12z'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 12px center;padding-right:32px;}
      .enc-f select option{background:#FFFFFF;color:#171310;}
      .enc-f input:focus,.enc-f select:focus{border-color:rgba(23,19,16,.5);}
      .enc-row{display:flex;gap:10px;}
      .enc-row .enc-f{flex:1;}
      .enc-sub{font-size:12px;font-weight:600;color:#4A443C;margin:16px 0 0;}
      .enc-opts{display:flex;gap:8px;margin-top:7px;}
      .enc-opt{flex:1;border:1px solid #DDD8D0;border-radius:11px;padding:10px 11px;cursor:pointer;background:#F6F4F0;text-align:left;transition:.15s;}
      .enc-opt.sel{border-color:#171310;background:rgba(23,19,16,.08);}
      .enc-opt b{font-size:13px;display:block;}
      .enc-opt.sel b{color:#171310;}
      .enc-opt small{font-size:11px;color:#8B857B;display:block;margin-top:2px;}
      .enc-cart{margin-top:14px;border:1px solid #E7E3DC;border-radius:12px;overflow:hidden;}
      .enc-cart-it{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;border-bottom:1px solid #EDEAE3;font-size:12.5px;}
      .enc-cart-it:last-child{border-bottom:0;}
      .enc-cart-it b{font-weight:700;}
      .enc-cart-it small{display:block;color:#8B857B;font-size:11px;margin-top:2px;}
      .enc-cart-it .mono{font-family:ui-monospace,Menlo,monospace;font-weight:700;white-space:nowrap;}
      .enc-total{margin-top:14px;padding-top:13px;border-top:1px solid #E7E3DC;}
      .enc-total .line{display:flex;align-items:center;justify-content:space-between;gap:10px;}
      .enc-total .line + .line{margin-top:6px;}
      .enc-total .k{font-size:11px;font-weight:600;letter-spacing:.04em;color:#8B857B;}
      .enc-total .k.hl{color:#171310;}
      .enc-total .v{text-align:right;}
      .enc-total .usd{font-size:14px;font-weight:700;}
      .enc-total .usd.big{font-size:19px;font-weight:800;letter-spacing:-.02em;}
      .enc-total .nio{font-size:11px;color:#8B857B;font-weight:600;}
      .enc-btn{width:100%;margin-top:16px;border:0;border-radius:12px;padding:15px;font-size:15px;font-weight:800;cursor:pointer;font-family:inherit;background:#171310;color:#F7F3EC;display:flex;align-items:center;justify-content:center;gap:8px;}
      .enc-btn:disabled{opacity:.55;cursor:default;}
      .enc-btn.wa{background:#25d366;color:#052012;}
      .enc-btn.ghost{background:transparent;border:1px solid rgba(0,0,0,.14);color:#171310;margin-top:9px;font-weight:700;font-size:14px;}
      .enc-btn.ghost:hover{background:rgba(0,0,0,.04);}
      .enc-err{margin-top:12px;color:#C0392B;font-size:13px;display:none;}
      .enc-hint{margin-top:12px;font-size:11px;color:#9C958A;line-height:1.5;text-align:center;}
      .enc-intl-note{margin-top:2px;padding:11px 13px;font-size:12px;color:#4A443C;line-height:1.5;background:#F6F4F0;border:1px solid #EDEAE3;border-radius:10px;}
      .enc-intl-note b{color:#171310;font-weight:700;}
      .enc-total .v .tiempo{font-size:14px;font-weight:800;color:#171310;}
      .enc-trust{margin-top:14px;display:grid;grid-template-columns:1fr 1fr;gap:8px;}
      .enc-trust .it{display:flex;align-items:center;gap:8px;font-size:11.5px;font-weight:600;color:#4A443C;padding:9px 10px;border:1px solid #EDEAE3;border-radius:10px;background:#F6F4F0;}
      .enc-trust .it .em{font-size:14px;flex:none;line-height:1;}
      .enc-trust-tag{margin-top:9px;text-align:center;font-size:11px;color:#8B857B;line-height:1.5;}
      .enc-trust-tag b{color:#171310;font-weight:700;}
      .enc-optin{display:flex;align-items:flex-start;gap:8px;margin-top:12px;font-size:12px;color:#4A443C;line-height:1.4;cursor:pointer;}
      .enc-optin input{width:16px;height:16px;margin-top:1px;accent-color:#171310;flex:none;}
      .enc-ok-ic{width:56px;height:56px;border-radius:50%;background:rgba(23,19,16,.14);color:#171310;display:grid;place-items:center;margin:6px auto 0;font-size:28px;}
      .enc-sol{font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:20px;color:#171310;text-align:center;margin-top:8px;letter-spacing:.06em;}
      .enc-cta-title{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#8B857B;margin:18px 0 8px;}
      .enc-acc{border:1px solid #E7E3DC;border-radius:12px;overflow:hidden;}
      .enc-acc .r{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px 13px;border-bottom:1px solid #EDEAE3;}
      .enc-acc .r:last-child{border-bottom:0;}
      .enc-acc .b{font-size:12.5px;font-weight:600;}
      .enc-acc .b small{display:block;color:#8B857B;font-weight:400;font-size:11px;margin-top:1px;}
      .enc-acc .num{font-family:ui-monospace,Menlo,monospace;font-size:13px;font-weight:700;color:#171310;background:rgba(0,0,0,.04);border:1px solid #E7E3DC;border-radius:8px;padding:5px 9px;cursor:pointer;white-space:nowrap;}
      .enc-acc .num:active{background:rgba(23,19,16,.15);}

      /* ===== Pasarela de pago (pantalla de éxito) ===== */
      .enc-card{position:relative;}
      .pz-x{position:absolute;top:16px;right:16px;z-index:2;}
      .pz-hero{text-align:center;padding:6px 0 2px;}
      .pz-check{width:64px;height:64px;border-radius:50%;background:#171310;color:#F7F3EC;display:grid;place-items:center;margin:0 auto;font-size:32px;font-weight:900;box-shadow:0 0 0 8px rgba(23,19,16,.12);}
      .pz-title{font-size:22px;font-weight:800;letter-spacing:-.02em;margin:14px 0 0;}
      .pz-sub{font-size:12.5px;color:#8B857B;margin:6px 0 10px;}
      .pz-code{display:inline-block;font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:17px;color:#171310;letter-spacing:.08em;background:rgba(23,19,16,.08);border:1px solid rgba(23,19,16,.3);border-radius:10px;padding:7px 16px;}
      .pz-pay{margin-top:18px;display:flex;gap:14px;flex-wrap:wrap;align-items:center;justify-content:space-between;padding:16px 18px;border:1px solid rgba(23,19,16,.28);background:rgba(23,19,16,.055);border-radius:16px;}
      .pz-pay-k{font-size:11px;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#171310;}
      .pz-pay-usd{font-size:34px;font-weight:900;letter-spacing:-.02em;line-height:1.05;margin-top:2px;}
      .pz-pay-nio{font-size:13px;color:#3A6DA8;font-weight:700;margin-top:2px;}
      .pz-clock{display:flex;gap:9px;align-items:flex-start;max-width:190px;}
      .pz-clock .ic{width:32px;height:32px;border-radius:50%;background:rgba(23,19,16,.12);color:#171310;display:grid;place-items:center;flex:none;font-size:16px;}
      .pz-clock b{font-size:13px;display:block;}
      .pz-clock small{font-size:11px;color:#8B857B;line-height:1.45;display:block;margin-top:2px;}
      .pz-sec{display:flex;align-items:center;gap:10px;margin:22px 0 12px;color:#8B857B;font-size:11px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;justify-content:center;}
      .pz-sec::before,.pz-sec::after{content:"";height:1px;flex:1;background:rgba(23,19,16,.18);max-width:60px;}
      .pz-steps{display:flex;align-items:flex-start;gap:4px;padding:14px 8px;border:1px solid #E7E3DC;border-radius:14px;background:#F6F4F0;}
      .pz-step{flex:1;text-align:center;min-width:0;}
      .pz-step .n{width:30px;height:30px;border-radius:50%;background:#171310;color:#F7F3EC;font-weight:800;font-size:13px;display:grid;place-items:center;margin:0 auto;}
      .pz-step .em{font-size:19px;margin-top:7px;line-height:1;}
      .pz-step b{display:block;font-size:11.5px;margin-top:6px;}
      .pz-step small{display:block;font-size:10px;color:#8B857B;line-height:1.35;margin-top:2px;}
      .pz-step .ar{align-self:center;color:#171310;font-size:15px;flex:none;padding-top:6px;}
      .pz-acc-title{display:flex;align-items:center;gap:7px;font-size:12.5px;font-weight:700;margin:20px 0 9px;}
      .pz-acc-title .em{font-size:15px;}
      .pz-accs{display:flex;flex-direction:column;gap:9px;}
      .pz-acc-row{display:flex;align-items:center;gap:11px;flex-wrap:wrap;padding:11px 12px;border:1px solid #E7E3DC;border-radius:13px;background:#F6F4F0;}
      .pz-badge{width:40px;height:40px;border-radius:50%;flex:none;display:grid;place-items:center;color:#fff;font-size:9px;font-weight:800;text-align:center;line-height:1.05;letter-spacing:.02em;}
      .pz-acc-info{flex:1;min-width:110px;}
      .pz-acc-info b{font-size:13px;font-weight:700;display:block;}
      .pz-acc-info small{font-size:11px;color:#8B857B;display:block;margin-top:1px;}
      .pz-acc-right{margin-left:auto;display:flex;flex-direction:column;align-items:flex-end;gap:7px;}
      .pz-acc-num{text-align:right;}
      .pz-acc-num .lbl{font-size:10px;color:#8B857B;text-transform:uppercase;letter-spacing:.06em;display:block;}
      .pz-acc-num .val{font-family:ui-monospace,Menlo,monospace;font-size:14px;font-weight:800;}
      .pz-copy{flex:none;border:1px solid rgba(23,19,16,.35);background:rgba(23,19,16,.06);color:#171310;border-radius:9px;padding:7px 11px;font-size:12px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;}
      .pz-copy:active{background:rgba(23,19,16,.18);}
      .pz-wa{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:16px;padding:14px 16px;border:1px solid rgba(37,211,102,.35);background:rgba(37,211,102,.07);border-radius:14px;}
      .pz-wa .tx{flex:1;min-width:150px;}
      .pz-wa b{font-size:13.5px;display:flex;align-items:center;gap:7px;}
      .pz-wa small{font-size:11.5px;color:#6B655C;display:block;margin-top:2px;}
      .pz-wa a{flex:none;background:#25d366;color:#052012;border-radius:11px;padding:11px 16px;font-size:13px;font-weight:800;text-decoration:none;white-space:nowrap;}
      .pz-help{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-top:11px;padding:13px 16px;border:1px solid #E7E3DC;border-radius:14px;}
      .pz-help .tx{flex:1;min-width:150px;}
      .pz-help b{font-size:13px;display:flex;align-items:center;gap:7px;}
      .pz-help small{font-size:11.5px;color:#8B857B;display:block;margin-top:2px;}
      .pz-help a{flex:none;border:1px solid rgba(0,0,0,.16);color:#171310;border-radius:11px;padding:10px 15px;font-size:12.5px;font-weight:700;text-decoration:none;white-space:nowrap;}
      .pz-again{width:100%;margin-top:14px;border:1px solid rgba(23,19,16,.4);background:rgba(23,19,16,.07);color:#171310;border-radius:12px;padding:13px;font-size:14px;font-weight:800;cursor:pointer;font-family:inherit;display:flex;align-items:center;justify-content:center;gap:8px;}
      .pz-again:hover{background:rgba(23,19,16,.12);}

      /* ===== Asistente de 3 pasos (Información · Pago · Confirmación) ===== */
      .enc-steps{display:flex;align-items:center;gap:6px;margin:16px 0 6px;}
      .enc-steps .st{display:flex;flex-direction:column;align-items:center;gap:5px;flex:none;}
      .enc-steps .st .n{width:27px;height:27px;border-radius:50%;border:2px solid #DDD8D0;color:#8B857B;display:grid;place-items:center;font-size:12px;font-weight:800;background:#fff;transition:.15s;}
      .enc-steps .st .lb{font-size:10px;font-weight:600;color:#8B857B;}
      .enc-steps .st.on .n,.enc-steps .st.done .n{border-color:#171310;background:#171310;color:#fff;}
      .enc-steps .st.on .lb,.enc-steps .st.done .lb{color:#171310;}
      .enc-steps .ln{flex:1;height:2px;background:#E7E3DC;border-radius:2px;}
      .enc-steps .ln.on{background:#171310;}
      .enc-pay-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;border:1px solid rgba(23,19,16,.16);background:#F6F4F0;border-radius:14px;margin-top:8px;}
      .enc-pay-bar .k{font-size:10.5px;font-weight:700;text-transform:uppercase;letter-spacing:.06em;color:#8B857B;}
      .enc-pay-bar .v{font-size:26px;font-weight:900;letter-spacing:-.02em;line-height:1.05;margin-top:2px;}
      .enc-pay-bar .nio{font-size:12px;color:#3A6DA8;font-weight:700;margin-top:2px;}
      .enc-pay-bar .code{font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:14px;color:#171310;}
      .enc-pm-hint{font-size:12px;color:#8B857B;margin:2px 0 0;}
      .enc-pm-list{border:1px solid #E7E3DC;border-radius:14px;overflow:hidden;margin-top:8px;}
      .enc-pm + .enc-pm{border-top:1px solid #EDEAE3;}
      .enc-pm-head{display:flex;align-items:center;gap:11px;width:100%;padding:13px 14px;background:#fff;border:0;cursor:pointer;text-align:left;font-family:inherit;color:#171310;}
      .enc-pm-head:hover{background:#F6F4F0;}
      .enc-pm-radio{width:19px;height:19px;border-radius:50%;border:2px solid #CFC9C0;flex:none;display:grid;place-items:center;}
      .enc-pm.sel .enc-pm-radio{border-color:#171310;}
      .enc-pm.sel .enc-pm-radio::after{content:"";width:9px;height:9px;border-radius:50%;background:#171310;}
      .enc-pm-badge{width:42px;height:30px;border-radius:7px;flex:none;display:grid;place-items:center;color:#fff;font-size:9px;font-weight:800;text-align:center;line-height:1.05;}
      .enc-pm-name{flex:1;min-width:0;}
      .enc-pm-name b{display:block;font-size:13.5px;font-weight:700;}
      .enc-pm-name small{display:block;font-size:11px;color:#8B857B;margin-top:1px;}
      .enc-pm-chev{flex:none;color:#B7B0A6;font-size:12px;transition:transform .2s;}
      .enc-pm.sel .enc-pm-chev{transform:rotate(180deg);color:#171310;}
      .enc-pm.sel,.enc-pm.sel .enc-pm-head{background:#F6F4F0;}
      .enc-pm-body{padding:2px 14px 14px 44px;}
      .enc-pm-row{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 0;border-top:1px solid #EDEAE3;font-size:12.5px;}
      .enc-pm-row:first-child{border-top:0;}
      .enc-pm-k{color:#8B857B;flex:none;}
      .enc-pm-v{font-weight:700;text-align:right;word-break:break-word;}
      .enc-pm-v.mono{font-family:ui-monospace,Menlo,monospace;}
      .enc-pm-copy{display:inline-flex;align-items:center;gap:8px;}
      .enc-pm-cp{border:1px solid rgba(23,19,16,.3);background:rgba(23,19,16,.05);color:#171310;border-radius:8px;padding:5px 9px;font-size:11px;font-weight:700;cursor:pointer;font-family:inherit;white-space:nowrap;}
      .enc-pm-cp:active{background:rgba(23,19,16,.16);}
      .enc-up{margin-top:10px;}
      .enc-up-drop{display:flex;align-items:center;gap:12px;padding:15px;border:1.5px dashed #CFC9C0;border-radius:12px;background:#F6F4F0;cursor:pointer;}
      .enc-up-drop:hover{border-color:#171310;}
      .enc-up-ic{width:40px;height:40px;border-radius:10px;background:rgba(23,19,16,.08);display:grid;place-items:center;flex:none;font-size:18px;}
      .enc-up-txt b{display:block;font-size:13px;}
      .enc-up-txt small{display:block;font-size:11px;color:#8B857B;margin-top:2px;}
      .enc-up-status{margin-top:10px;font-size:12.5px;font-weight:600;padding:10px 12px;border-radius:10px;line-height:1.4;}
      .enc-up-load{color:#8a6d00;background:#fdf3d6;border:1px solid #f0e0a8;}
      .enc-up-done{color:#1a6b34;background:#e5f6e9;border:1px solid #b8e6c4;}
      .enc-up-error{color:#a3271f;background:#fbe6e4;border:1px solid #f0c4bf;}
      .enc-ok-list{margin-top:16px;display:flex;flex-direction:column;gap:11px;}
      .enc-ok-item{display:flex;gap:10px;align-items:flex-start;font-size:12.5px;color:#4A443C;line-height:1.45;}
      .enc-ok-item .em{font-size:15px;flex:none;line-height:1.2;}
      .enc-back{width:100%;margin-top:16px;border:1px solid rgba(23,19,16,.16);background:transparent;color:#171310;border-radius:12px;padding:13px;font-size:14px;font-weight:700;cursor:pointer;font-family:inherit;}
      .enc-back:hover{background:rgba(0,0,0,.04);}
    `;
    document.head.appendChild(s);
  }

  // ── Animación de "Pedido confirmado" ─────────────────────────────────────
  // Al crear el encargo, antes de mandar al checkout, se ve una camioneta de reparto
  // HAUSLINE que cruza la pantalla llevando el paquete. Es solo visual: el redirect
  // (cb) está GARANTIZADO por un timer + una red de seguridad, así que aunque la
  // animación no corra (navegador viejo, etc.) el pedido siempre avanza al pago.
  function inyectarEstilosAnim(){
    if(document.getElementById("pa-css")) return;
    const st = document.createElement("style");
    st.id = "pa-css";
    st.textContent = `
      .pa-fondo{position:fixed;inset:0;z-index:100000;display:grid;place-items:center;padding:24px;background:rgba(3,5,3,.94);-webkit-backdrop-filter:blur(6px);backdrop-filter:blur(6px);animation:pa-fade .3s ease;font-family:inherit;}
      @keyframes pa-fade{from{opacity:0}to{opacity:1}}
      .pa-wrap{width:100%;max-width:440px;text-align:center;}
      .pa-stage{position:relative;height:156px;border-radius:24px;overflow:hidden;background:linear-gradient(180deg,#141911,#0a0d08);border:1px solid rgba(255,255,255,.08);box-shadow:0 24px 70px rgba(0,0,0,.55);}
      .pa-road{position:absolute;left:0;right:0;bottom:0;height:44px;background:#191d15;border-top:2px solid rgba(255,255,255,.07);}
      .pa-lane{position:absolute;left:-48px;right:-48px;top:20px;height:3px;border-radius:2px;background:repeating-linear-gradient(90deg,rgba(183,255,0,.55) 0 24px,transparent 24px 48px);animation:pa-lane .45s linear infinite;}
      @keyframes pa-lane{to{transform:translateX(-48px)}}
      .pa-van{position:absolute;bottom:24px;left:0;width:158px;height:76px;animation:pa-drive 2.6s cubic-bezier(.45,0,.15,1) forwards;}
      @keyframes pa-drive{0%{transform:translateX(-180px)}40%{transform:translateX(120px)}60%{transform:translateX(120px)}100%{transform:translateX(560px)}}
      .pa-wheel{transform-box:fill-box;transform-origin:center;animation:pa-spin .42s linear infinite;}
      @keyframes pa-spin{to{transform:rotate(360deg)}}
      .pa-title{margin-top:24px;font-size:22px;font-weight:800;letter-spacing:-.01em;color:#fff;opacity:0;transform:translateY(8px);animation:pa-pop .45s ease .95s forwards;}
      .pa-title b{color:#b7ff00;}
      .pa-sub{margin-top:7px;font-size:13.5px;line-height:1.4;color:#9aa39a;opacity:0;transform:translateY(8px);animation:pa-pop .45s ease 1.2s forwards;}
      @keyframes pa-pop{to{opacity:1;transform:none}}
      @media (prefers-reduced-motion: reduce){
        .pa-van{animation:none;left:50%;transform:translateX(-50%);}
        .pa-wheel,.pa-lane{animation:none;}
        .pa-title,.pa-sub{animation-delay:.05s;}
      }
    `;
    document.head.appendChild(st);
  }
  function animacionPedido(cb){
    let hecho = false;
    const go = () => { if(hecho) return; hecho = true; try{ cb(); }catch(_){} };
    try{
      inyectarEstilosAnim();
      const reduce = window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches;
      const ov = document.createElement("div");
      ov.className = "pa-fondo";
      ov.innerHTML = `
        <div class="pa-wrap">
          <div class="pa-stage">
            <div class="pa-road"><div class="pa-lane"></div></div>
            <svg class="pa-van" viewBox="0 0 158 76" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
              <ellipse cx="72" cy="70" rx="66" ry="5" fill="rgba(0,0,0,.35)"/>
              <g><rect x="26" y="4" width="26" height="14" rx="2" fill="#d8a24a"/><rect x="37.5" y="4" width="3" height="14" fill="#b6853a"/><rect x="26" y="9.8" width="26" height="2.4" fill="#b6853a"/></g>
              <rect x="4" y="20" width="96" height="34" rx="6" fill="#f4f6f1"/>
              <rect x="4" y="44" width="96" height="8" fill="#b7ff00"/>
              <text x="12" y="37" font-family="Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="1" fill="#10130e">HAUSLINE</text>
              <path d="M100 26 h30 a6 6 0 0 1 5 3 l7 12 a4 4 0 0 1 .6 2 v9 a2 2 0 0 1 -2 2 h-40.6 a2 2 0 0 1 -2 -2 V28 a2 2 0 0 1 2 -2 z" fill="#f4f6f1"/>
              <path d="M129 30 h4 a3 3 0 0 1 2.5 1.4 l5.2 8.6 h-11.7 z" fill="#2b322a"/>
              <rect x="141" y="42" width="4" height="4" rx="1" fill="#b7ff00"/>
              <g class="pa-wheel"><circle cx="30" cy="56" r="10" fill="#14180f"/><path d="M30 47 V65 M21 56 H39" stroke="#39412f" stroke-width="1.6" stroke-linecap="round"/><circle cx="30" cy="56" r="3.4" fill="#b7ff00"/></g>
              <g class="pa-wheel"><circle cx="112" cy="56" r="10" fill="#14180f"/><path d="M112 47 V65 M103 56 H121" stroke="#39412f" stroke-width="1.6" stroke-linecap="round"/><circle cx="112" cy="56" r="3.4" fill="#b7ff00"/></g>
            </svg>
          </div>
          <div class="pa-title">¡Pedido confirmado! <b>✓</b></div>
          <div class="pa-sub">Preparando su envío — le llevamos al pago seguro…</div>
        </div>`;
      document.body.appendChild(ov);
      document.body.style.overflow = "hidden";
      const espera = reduce ? 950 : 2600;
      setTimeout(go, espera);
      setTimeout(go, espera + 1600); // red de seguridad: el pedido siempre avanza
    }catch(_){
      // Si algo falla al montar la animación, redirige de una para no bloquear el pedido.
      go();
    }
  }

  let fondo = null, card = null;
  function ensure(){
    if(fondo) return;
    inyectarEstilos();
    fondo = document.createElement("div");
    fondo.className = "enc-fondo";
    fondo.addEventListener("click", (e)=>{ if(e.target === fondo) cerrar(); });
    card = document.createElement("div");
    card.className = "enc-card";
    fondo.appendChild(card);
    document.body.appendChild(fondo);
  }
  // ── Teclado del teléfono (iOS/Android) ───────────────────────────────────
  // La hoja es fija (position:fixed) y anclada abajo; al abrir el teclado el `vh`
  // NO cambia, así que la parte de abajo del formulario (correo, botón) quedaba
  // TAPADA por el teclado y no se podía subir a verla. Con VisualViewport
  // ajustamos la altura/posición de la hoja al área visible real (encima del
  // teclado) y llevamos el campo enfocado a la vista.
  function ajustarTeclado(){
    if(!fondo || !fondo.classList.contains("activo") || !window.visualViewport) return;
    const vv = window.visualViewport;
    fondo.style.height = vv.height + "px";
    fondo.style.top = vv.offsetTop + "px";
    fondo.style.bottom = "auto";
  }
  function resetTeclado(){ if(fondo){ fondo.style.height = ""; fondo.style.top = ""; fondo.style.bottom = ""; } }
  function onFocusIn(e){
    if(!card || !card.contains(e.target)) return;
    // Espera a que el teclado termine de abrir y centra el campo dentro de la hoja.
    setTimeout(() => { try{ e.target.scrollIntoView({ block:"center", behavior:"smooth" }); }catch(_){} }, 250);
  }
  function abrir(){
    ensure(); fondo.classList.add("activo"); document.body.style.overflow = "hidden";
    if(window.visualViewport){ window.visualViewport.addEventListener("resize", ajustarTeclado); window.visualViewport.addEventListener("scroll", ajustarTeclado); }
    document.addEventListener("focusin", onFocusIn);
    ajustarTeclado();
  }
  function cerrar(){
    if(fondo){ fondo.classList.remove("activo"); document.body.style.overflow = ""; }
    if(window.visualViewport){ window.visualViewport.removeEventListener("resize", ajustarTeclado); window.visualViewport.removeEventListener("scroll", ajustarTeclado); }
    document.removeEventListener("focusin", onFocusIn);
    resetTeclado();
  }

  function fmtUSD(n){ return "$" + (Math.round((Number(n)||0)*100)/100).toLocaleString("en-US"); }
  function fmtNIO(n){ return "C$" + (Number(n)||0).toLocaleString("en-US"); }
  function cordobas(usd){ return (typeof cordobasCerrados==="function") ? cordobasCerrados(usd) : Math.ceil((Number(usd)||0)*(typeof HAUSLINE_EXCHANGE_RATE!=="undefined"?HAUSLINE_EXCHANGE_RATE:37)/10)*10; }
  function esc(v){ return String(v==null?"":v).replace(/[&<>"]/g, c=>({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c])); }
  function waNumero(){ return (typeof WHATSAPP_NUMERO!=="undefined"&&WHATSAPP_NUMERO) || (typeof WHATSAPP!=="undefined"&&WHATSAPP) || "50578995116"; }
  function envioCfg(){ return (typeof HAUSLINE_ENVIO!=="undefined") ? HAUSLINE_ENVIO : { estandar:{dias:"20 a 25 días",recargo:0}, rapido:{dias:"15 a 20 días",recargo:15} }; }
  // "Compra con confianza": tira breve de seguridad cerca del botón de confirmar.
  function trustHTML(){
    return `
      <div class="enc-trust">
        <div class="it"><span class="em">🔒</span>Compra segura</div>
        <div class="it"><span class="em">🛡️</span>Pago protegido</div>
        <div class="it"><span class="em">📦</span>Seguimiento del pedido</div>
        <div class="it"><span class="em">💬</span>Soporte por WhatsApp</div>
      </div>
      <div class="enc-trust-tag"><b>Compra con confianza.</b> Le mantenemos informado desde la confirmación hasta la entrega de su pedido.</div>`;
  }

  // Pastilla de color por banco para la lista de cuentas de la pasarela.
  function badgeCuenta(c){
    const banco=(c.banco||"").toUpperCase(), moneda=(c.moneda||"").toLowerCase();
    if(banco.includes("LAFISE")) return { bg:(moneda.indexOf("d")===0||moneda.includes("dól")||moneda.includes("dol")?"#12a15a":"#0e8a8a"), label:"LAFISE" };
    if(banco.includes("BAC")) return { bg:"#c0392b", label:"BAC" };
    if(banco.includes("BILLETERA")||banco.includes("MOVIL")||banco.includes("MÓVIL")) return { bg:"#7c4dbd", label:"📱" };
    return { bg:"#3a3f3c", label:(c.banco||"").slice(0,5).toUpperCase() };
  }
  function esBilletera(c){ const b=(c.banco||"").toLowerCase(); return b.includes("billetera")||b.includes("movil")||b.includes("móvil"); }

  // Departamentos de Nicaragua para el encargo (se guarda como ubicación del cliente y
  // sirve para calcular el envío: Managua = delivery; el resto = bus / Cargotrans).
  var DEPARTAMENTOS_NI = ["Managua","Masaya","Carazo","Granada","Rivas","León","Chinandega","Estelí","Madriz","Nueva Segovia","Matagalpa","Jinotega","Boaco","Chontales","Río San Juan","RACCN (Costa Caribe Norte)","RACCS (Costa Caribe Sur)"];
  function deptoOptions(sel){ return '<option value="">Seleccione su departamento</option>' + DEPARTAMENTOS_NI.map(function(d){ return '<option value="'+esc(d)+'"'+(sel===d?" selected":"")+'>'+esc(d)+'</option>'; }).join(""); }

  // Países a los que enviamos (a todo el mundo). Nicaragua va primero y es el valor por
  // defecto. Para envíos fuera de Nicaragua, el costo del envío se COTIZA por WhatsApp.
  var PAISES = ["Nicaragua","Costa Rica","Panamá","Honduras","El Salvador","Guatemala","Belice","México","Estados Unidos","Canadá","Colombia","Venezuela","Ecuador","Perú","Bolivia","Chile","Argentina","Uruguay","Paraguay","Brasil","República Dominicana","Cuba","Puerto Rico","Haití","Jamaica","Trinidad y Tobago","España","Portugal","Francia","Italia","Alemania","Reino Unido","Irlanda","Países Bajos","Bélgica","Luxemburgo","Suiza","Austria","Dinamarca","Noruega","Suecia","Finlandia","Islandia","Polonia","República Checa","Eslovaquia","Hungría","Rumanía","Bulgaria","Grecia","Croacia","Eslovenia","Serbia","Ucrania","Rusia","Turquía","Israel","Emiratos Árabes Unidos","Catar","Arabia Saudita","Kuwait","Baréin","Omán","Jordania","Líbano","Egipto","Marruecos","Argelia","Túnez","Sudáfrica","Nigeria","Kenia","Ghana","Etiopía","China","Japón","Corea del Sur","Taiwán","Hong Kong","Singapur","Malasia","Tailandia","Vietnam","Filipinas","Indonesia","India","Pakistán","Bangladés","Sri Lanka","Australia","Nueva Zelanda","Otro país"];
  function paisOptions(sel){ sel = sel || "Nicaragua"; return PAISES.map(function(p){ return '<option value="'+esc(p)+'"'+(sel===p?" selected":"")+'>'+esc(p)+'</option>'; }).join(""); }

  // Bloque de ubicación del formulario: País + (Departamento si es Nicaragua, o
  // Ciudad + Dirección + aviso de cotización si es internacional). Compartido por el
  // formulario de producto único y el del carrito.
  function ubicacionNI(sel){ return '<div class="enc-f"><label>Departamento / ciudad *</label><select name="departamento" required>'+deptoOptions(sel)+'</select></div>'; }
  function ubicacionIntl(){
    return ''
      + '<div class="enc-f"><label>Ciudad *</label><input name="ciudad" autocomplete="address-level2" placeholder="Ej. Miami" required></div>'
      + '<div class="enc-f"><label>Dirección completa *</label><input name="direccion" autocomplete="street-address" placeholder="Calle, número, ZIP / código postal" required></div>'
      + '<div class="enc-intl-note">🌍 <b>Envío internacional:</b> el costo del envío se cotiza por WhatsApp según su país. El precio que ve es solo el del producto; el tiempo de entrega también se coordina por WhatsApp.</div>';
  }
  function ubicacionHTML(){
    return ''
      + '<div class="enc-f"><label>País *</label><select name="pais" data-pais required>'+paisOptions("Nicaragua")+'</select></div>'
      + '<div data-ubicacion>'+ubicacionNI("")+'</div>';
  }
  // Cambia el bloque de ubicación según el país elegido. Se llama tras renderizar el form.
  function wireUbicacion(form){
    var sel = form.querySelector("[data-pais]"); if(!sel) return;
    sel.addEventListener("change", function(){
      var box = form.querySelector("[data-ubicacion]"); if(!box) return;
      box.innerHTML = (sel.value === "Nicaragua") ? ubicacionNI("") : ubicacionIntl();
    });
  }
  // Lee y valida la ubicación. Devuelve {ok, internacional, pais, ciudad, direccion, errMsg}.
  // Para que el país quede VISIBLE en el panel de tracking (que muestra cliente_ciudad),
  // en envíos internacionales guardamos "Ciudad, País" en ciudad y la calle en dirección.
  function leerUbicacion(form){
    var pais = (form.pais && form.pais.value) ? form.pais.value : "Nicaragua";
    if(pais === "Nicaragua"){
      var dep = form.departamento ? form.departamento.value : "";
      return { ok: !!dep, internacional: false, pais: pais, ciudad: dep, direccion: null, errMsg: "Elija su departamento." };
    }
    var ciudad = form.ciudad ? form.ciudad.value.trim() : "";
    var direccion = form.direccion ? form.direccion.value.trim() : "";
    return { ok: !!(ciudad && direccion), internacional: true, pais: pais,
      ciudad: ciudad ? (ciudad + ", " + pais) : pais, direccion: direccion || null,
      errMsg: "Complete su ciudad y dirección para el envío internacional." };
  }

  // HTML de la pasarela de pago (pantalla de éxito), compartido por producto y carrito.
  // o = { titulo, subCodigo, codigo, montoAhora, parcial, waMsg, ayudaMsg }
  function pasarelaOkHTML(o){
    const cuentas=(typeof HAUSLINE_CUENTAS!=="undefined"?HAUSLINE_CUENTAS:[]);
    const usd=fmtUSD(o.montoAhora), nio=fmtNIO(cordobas(o.montoAhora));
    const filas=cuentas.map(c=>{
      const bd=badgeCuenta(c);
      return `<div class="pz-acc-row">
        <span class="pz-badge" style="background:${bd.bg}">${bd.label}</span>
        <div class="pz-acc-info"><b>${esc(c.banco)}${c.moneda?" · "+esc(c.moneda):""}</b><small>${esc(c.titular)}</small></div>
        <div class="pz-acc-right"><div class="pz-acc-num"><span class="lbl">${esBilletera(c)?"Número":"Cuenta"}</span><span class="val">${esc(c.numero)}</span></div><button class="pz-copy" type="button" data-copiar="${esc(c.numero)}">⧉ Copiar</button></div>
      </div>`;
    }).join("");
    const accs = filas || `<div class="pz-acc-row"><div class="pz-acc-info"><b>Escríbanos por WhatsApp para los datos de pago</b></div></div>`;
    return `
      <button class="enc-x pz-x" type="button" aria-label="Cerrar">&times;</button>
      <div class="pz-hero">
        <div class="pz-check">✓</div>
        <h3 class="pz-title">${esc(o.titulo)}</h3>
        <div class="pz-sub">${esc(o.subCodigo)}</div>
        <div class="pz-code">${esc(o.codigo)}</div>
      </div>
      <div class="pz-pay">
        <div><div class="pz-pay-k">${o.parcial?"Total a pagar (50%)":"Total a pagar"}</div><div class="pz-pay-usd">${usd}</div><div class="pz-pay-nio">≈ ${nio}</div></div>
        <div class="pz-clock"><span class="ic">⏱</span><div><b>Tiene 24 horas para pagar</b><small>Si no recibimos su pago en este tiempo, su encargo será cancelado.</small></div></div>
      </div>
      <div class="pz-sec">¿Cómo pagar?</div>
      <div class="pz-steps">
        <div class="pz-step"><div class="n">1</div><div class="em">🏦</div><b>Elija una cuenta</b><small>La cuenta a la que va a transferir</small></div>
        <div class="ar">→</div>
        <div class="pz-step"><div class="n">2</div><div class="em">📲</div><b>Transfiera el monto</b><small>Envíe exactamente ${usd}</small></div>
        <div class="ar">→</div>
        <div class="pz-step"><div class="n">3</div><div class="em">💬</div><b>Envíe su comprobante</b><small>Subí su comprobante por WhatsApp</small></div>
      </div>
      <div class="pz-acc-title"><span class="em">🚚</span> Transfiera a cualquiera de estas cuentas</div>
      <div class="pz-accs">${accs}</div>
      <div class="pz-wa"><div class="tx"><b>💬 Envíe su comprobante por WhatsApp</b><small>Subí su comprobante para confirmar su pago</small></div><a href="https://wa.me/${waNumero()}?text=${encodeURIComponent(o.waMsg)}" target="_blank" rel="noopener noreferrer">Abrir WhatsApp ↗</a></div>
      <div class="pz-help"><div class="tx"><b>🎧 ¿Necesita ayuda?</b><small>Escríbanos por WhatsApp y le ayudamos.</small></div><a href="https://wa.me/${waNumero()}?text=${encodeURIComponent(o.ayudaMsg)}" target="_blank" rel="noopener noreferrer">Contactar soporte</a></div>
      <button class="pz-again" type="button">🛍️ Encargar otro producto</button>
      <div class="enc-hint">Guarde su código <b style="color:#171310">${esc(o.codigo)}</b> para dar seguimiento a su pedido. Si no coordina el pago en 24 h, se cancela solo.</div>`;
  }
  function bindPasarela(){
    const x=card.querySelector(".enc-x"); if(x) x.addEventListener("click", cerrar);
    // "Encargar otro producto": cierra el comprobante y vuelve al catálogo (misma pestaña).
    const again=card.querySelector(".pz-again"); if(again) again.addEventListener("click", ()=>{ cerrar(); window.location.href = "/"; });
    card.querySelectorAll("[data-copiar]").forEach(b=>b.addEventListener("click", ()=>{
      const n=b.getAttribute("data-copiar"); if(navigator.clipboard) navigator.clipboard.writeText(n).catch(()=>{});
      const o=b.innerHTML; b.innerHTML="✓ ¡Copiado!"; setTimeout(()=>{ b.innerHTML=o; }, 1200);
    }));
  }

  // Casilla de consentimiento para email marketing (opt-in). Va junto al correo.
  function optinHTML(){
    return `<label class="enc-optin"><input type="checkbox" name="optin" checked> Quiero recibir novedades y ofertas de HAUSLINE por correo.</label>`;
  }
  // Guarda el/los códigos del pedido en el navegador para que el cliente pueda VOLVER
  // a su pedido (ver cuentas / estado) aunque cierre la página. Lo lee mipedido.js.
  function recordarPedido(codigos, producto){
    try{
      var arr = JSON.parse(localStorage.getItem("hausline_pedidos") || "[]");
      (Array.isArray(codigos) ? codigos : [codigos]).forEach(function(c){
        if(c) arr.push({ codigo: String(c), producto: producto || "", ts: Date.now() });
      });
      localStorage.setItem("hausline_pedidos", JSON.stringify(arr.slice(-6)));
    }catch(e){}
  }

  // Alta en la lista de suscriptores (con consentimiento). Fire-and-forget: nunca
  // bloquea ni rompe la creación del encargo si falla.
  function suscribir(correo, nombre, optin){
    if(!optin || !correo) return;
    try{
      fetch(SUPABASE_URL + "rpc/suscribir_publico", {
        method: "POST",
        headers: { "Content-Type":"application/json", "apikey": SUPABASE_ANON_KEY, "Authorization": "Bearer " + SUPABASE_ANON_KEY },
        body: JSON.stringify({ p_correo: correo, p_nombre: nombre || null, p_fuente: "checkout" })
      }).catch(function(){});
    }catch(e){}
  }

  // Google Customer Reviews: guardamos los datos del pedido recién creado para que la página
  // de confirmación (/checkout/) muestre el módulo de opt-in de Google (encuesta de reseña).
  // Solo si el cliente dejó correo (Google envía la encuesta por email). Se pasa por
  // sessionStorage a propósito: NO exponemos el correo en la URL ni en la base pública.
  function guardarDatosResenaGoogle(codigo, correo, envio){
    try{
      if(!codigo || !correo) return;
      var dias = envio === "rapido" ? 17 : 25; // margen holgado sobre el tiempo de entrega
      var f = new Date(Date.now() + dias * 24 * 60 * 60 * 1000);
      var fecha = f.getFullYear() + "-" + String(f.getMonth() + 1).padStart(2, "0") + "-" + String(f.getDate()).padStart(2, "0");
      sessionStorage.setItem("hausline_gcr", JSON.stringify({
        order_id: String(codigo),
        email: String(correo),
        estimated_delivery_date: fecha
      }));
    }catch(e){}
  }

  // ── ASISTENTE DE 3 PASOS (compartido por producto único y carrito) ──────────
  // Paso 1 = Información (formulario), Paso 2 = Pago (cuentas + comprobante),
  // Paso 3 = Confirmación. El SOL-#### se crea al pasar de 1→2 y NO cambia: sigue
  // siendo SOL hasta que el admin confirma el pago (recién ahí nace el pedido HS).
  function esCord(c){ var m=String(c&&c.moneda||"").toLowerCase(); return m.indexOf("c")===0||m.indexOf("cór")>=0||m.indexOf("cor")>=0; }
  function topHTML(t){ return '<div class="enc-top"><h3>'+esc(t)+'</h3><button class="enc-x" type="button" aria-label="Cerrar">&times;</button></div>'; }
  function bindTop(){ var x=card.querySelector(".enc-x"); if(x) x.addEventListener("click", cerrar); }
  function stepperHTML(paso){
    function st(n,lb){ var cls = paso>n?"done":(paso===n?"on":""); return '<div class="st '+cls+'"><span class="n">'+(paso>n?"✓":n)+'</span><span class="lb">'+lb+'</span></div>'; }
    function ln(n){ return '<div class="ln'+(paso>n?" on":"")+'"></div>'; }
    return '<div class="enc-steps">'+st(1,"Información")+ln(1)+st(2,"Pago")+ln(2)+st(3,"Confirmación")+'</div>';
  }
  // Lista de cuentas tipo pasarela: el número se despliega al seleccionar el banco.
  function cuentasAccordionHTML(monto){
    var cuentas = (typeof HAUSLINE_CUENTAS!=="undefined"?HAUSLINE_CUENTAS:[]);
    if(!cuentas.length) return '<div class="enc-intl-note"><b>Escríbanos por WhatsApp</b> y le damos los datos de pago.</div>';
    return '<div class="enc-pm-list">'+cuentas.map(function(cu,i){
      var bd=badgeCuenta(cu), cord=esCord(cu);
      var montoNum = cord ? String(cordobas(monto)) : (Number(monto)||0).toFixed(2);
      var montoTxt = cord ? fmtNIO(cordobas(monto)) : fmtUSD(monto);
      var etq = esBilletera(cu)?"Número":"N° de cuenta";
      return '<div class="enc-pm" data-acct="'+i+'">'
        + '<button class="enc-pm-head" type="button" aria-expanded="false">'
        +   '<span class="enc-pm-radio"></span>'
        +   '<span class="enc-pm-badge" style="background:'+bd.bg+'">'+bd.label+'</span>'
        +   '<span class="enc-pm-name"><b>'+esc(cu.banco)+(cu.moneda?" · "+esc(cu.moneda):"")+'</b><small>Transferencia bancaria</small></span>'
        +   '<span class="enc-pm-chev">▾</span>'
        + '</button>'
        + '<div class="enc-pm-body" hidden>'
        +   '<div class="enc-pm-row"><span class="enc-pm-k">'+etq+'</span><span class="enc-pm-copy"><span class="enc-pm-v mono">'+esc(cu.numero)+'</span><button class="enc-pm-cp" type="button" data-cp="'+esc(cu.numero)+'">Copiar</button></span></div>'
        +   '<div class="enc-pm-row"><span class="enc-pm-k">Monto exacto</span><span class="enc-pm-copy"><span class="enc-pm-v mono">'+esc(montoTxt)+'</span><button class="enc-pm-cp" type="button" data-cp="'+esc(montoNum)+'">Copiar</button></span></div>'
        +   '<div class="enc-pm-row"><span class="enc-pm-k">Titular</span><span class="enc-pm-v">'+esc(cu.titular)+'</span></div>'
        + '</div></div>';
    }).join("")+'</div>';
  }
  function wireCuentas(root){
    var pms = root.querySelectorAll(".enc-pm[data-acct]");
    function toggle(pm){
      var abrir = !pm.classList.contains("sel");
      for(var i=0;i<pms.length;i++){ pms[i].classList.remove("sel"); var h=pms[i].querySelector(".enc-pm-head"); if(h)h.setAttribute("aria-expanded","false"); var b=pms[i].querySelector(".enc-pm-body"); if(b)b.hidden=true; }
      if(abrir){ pm.classList.add("sel"); var h2=pm.querySelector(".enc-pm-head"); if(h2)h2.setAttribute("aria-expanded","true"); var b2=pm.querySelector(".enc-pm-body"); if(b2)b2.hidden=false; }
    }
    for(var i=0;i<pms.length;i++){ (function(pm){ var h=pm.querySelector(".enc-pm-head"); if(h) h.addEventListener("click", function(){ toggle(pm); }); })(pms[i]); }
    root.querySelectorAll("[data-cp]").forEach(function(b){ b.addEventListener("click", function(e){ e.stopPropagation(); var v=b.getAttribute("data-cp"); if(navigator.clipboard) navigator.clipboard.writeText(v).catch(function(){}); var o=b.textContent; b.textContent="✓ Copiado"; setTimeout(function(){ b.textContent=o; },1200); }); });
  }
  // Sube el comprobante al bucket privado y lo registra en la solicitud (opcional).
  function subirComp(file, codigo){
    var st=card.querySelector("#encUpStatus"), drop=card.querySelector("#encUpDrop");
    function set(t,m){ if(!st)return; st.hidden=false; st.className="enc-up-status enc-up-"+t; st.textContent=m; if(drop) drop.style.display=(t==="load"||t==="done")?"none":""; }
    if(!file) return;
    if(!/^(image\/|application\/pdf)/.test(file.type||"")){ set("error","Formato no válido. Suba una imagen o PDF."); return; }
    if(file.size>6*1024*1024){ set("error","El archivo pesa demasiado (máx. 6 MB)."); return; }
    set("load","Subiendo su comprobante…");
    var K=(typeof SUPABASE_ANON_KEY!=="undefined"?SUPABASE_ANON_KEY:""), U=(typeof SUPABASE_URL!=="undefined"?SUPABASE_URL:"");
    var base=U.replace(/\/rest\/v1\/?$/,"");
    var ext=String(file.name||"").split(".").pop().toLowerCase().replace(/[^a-z0-9]/g,"") || (file.type.indexOf("pdf")>=0?"pdf":"jpg");
    var ruta=String(codigo).replace(/[^A-Za-z0-9-]/g,"")+"/"+Date.now()+"."+ext;
    fetch(base+"/storage/v1/object/comprobantes/"+ruta.split("/").map(encodeURIComponent).join("/"),{method:"POST",headers:{apikey:K,Authorization:"Bearer "+K,"Content-Type":file.type||"application/octet-stream","x-upsert":"true"},body:file})
      .then(function(r){ if(!r.ok) throw 0; return fetch(U+"rpc/registrar_comprobante_publico",{method:"POST",headers:{"Content-Type":"application/json",apikey:K,Authorization:"Bearer "+K},body:JSON.stringify({p_codigo:codigo,p_ruta:ruta})}); })
      .then(function(r){ return r.ok?r.json():false; })
      .then(function(ok){ if(!ok) throw 0; set("done","¡Listo! Recibimos su comprobante. Lo verificamos y le contactamos por WhatsApp."); })
      .catch(function(){ set("error","No se pudo subir el comprobante. Pruebe de nuevo o envíelo por WhatsApp."); });
  }
  // Paso 2 (Pago) y Paso 3 (Confirmación). o = { codigo, monto, nombre }.
  function entrarPago(o){
    var waMsg = "Hola" + (o.nombre?", soy "+o.nombre:"") + ". Acabo de realizar el pago de mi encargo " + o.codigo + " por " + fmtUSD(o.monto) + ". Adjunto mi comprobante.";
    var waHref = "https://wa.me/"+waNumero()+"?text="+encodeURIComponent(waMsg);
    card.innerHTML = topHTML("Pago") + stepperHTML(2)
      + '<div class="enc-pay-bar"><div><div class="k">Total a pagar</div><div class="v">'+fmtUSD(o.monto)+'</div><div class="nio">≈ '+fmtNIO(cordobas(o.monto))+'</div></div>'
      +   '<div style="text-align:right"><div class="k">Código</div><div class="code">'+esc(o.codigo)+'</div></div></div>'
      + '<div class="enc-cta-title">Elija cómo pagar</div>'
      + '<p class="enc-pm-hint">Toque el banco al que va a transferir para ver el número de cuenta.</p>'
      + cuentasAccordionHTML(o.monto)
      + '<div class="enc-cta-title">Envíe su comprobante</div>'
      + '<a class="enc-btn wa" href="'+waHref+'" target="_blank" rel="noopener noreferrer">Enviar comprobante por WhatsApp</a>'
      + '<div class="enc-up"><label class="enc-up-drop" id="encUpDrop"><input type="file" id="encUpInput" accept="image/*,application/pdf" hidden><span class="enc-up-ic">📎</span><span class="enc-up-txt"><b>O suba su comprobante aquí</b><small>Imagen o PDF · opcional · máximo 6 MB</small></span></label><div class="enc-up-status" id="encUpStatus" hidden></div></div>'
      + '<button class="enc-btn" id="encConfirmar" type="button">CONFIRMAR PEDIDO</button>'
      + '<div class="enc-hint">También puede pagar más tarde: guarde su código <b style="color:#171310">'+esc(o.codigo)+'</b> y vuelva cuando quiera. Si no coordina en 24 h, el encargo se cancela solo.</div>';
    bindTop();
    wireCuentas(card);
    var input=card.querySelector("#encUpInput"); if(input) input.addEventListener("change", function(){ if(this.files&&this.files[0]) subirComp(this.files[0], o.codigo); });
    var conf=card.querySelector("#encConfirmar"); if(conf) conf.addEventListener("click", function(){ mostrarOk(o.codigo); });
    if(card.parentElement) card.parentElement.scrollTop = 0; card.scrollTop = 0;
  }
  function mostrarOk(codigo){
    card.innerHTML = topHTML("Confirmación") + stepperHTML(3)
      + '<div class="enc-ok-ic">✓</div>'
      + '<h3 style="text-align:center;font-size:20px;font-weight:800;margin:12px 0 0">¡Gracias por su compra!</h3>'
      + '<p style="text-align:center;font-size:13px;color:#8B857B;margin:6px 0 0;line-height:1.5">Su pedido fue recibido y está en proceso. Verificamos su pago y le contactamos.</p>'
      + '<div class="enc-cta-title" style="text-align:center">Código de seguimiento</div>'
      + '<div style="text-align:center"><span class="pz-code">'+esc(codigo)+'</span> <button class="enc-pm-cp" type="button" data-cp="'+esc(codigo)+'" style="margin-left:6px">Copiar</button></div>'
      + '<div class="enc-ok-list">'
      +   '<div class="enc-ok-item"><span class="em">✉️</span><span>Le enviamos un correo con los detalles del pedido (si dejó su correo).</span></div>'
      +   '<div class="enc-ok-item"><span class="em">💬</span><span>Puede contactarnos por WhatsApp si tiene alguna duda.</span></div>'
      +   '<div class="enc-ok-item"><span class="em">📦</span><span>Siga el estado de su pedido en tiempo real con su código.</span></div>'
      + '</div>'
      + '<button class="enc-back" id="encVolver" type="button">Volver a la tienda</button>';
    bindTop();
    card.querySelectorAll("[data-cp]").forEach(function(b){ b.addEventListener("click", function(){ var v=b.getAttribute("data-cp"); if(navigator.clipboard) navigator.clipboard.writeText(v).catch(function(){}); var o=b.textContent; b.textContent="✓ Copiado"; setTimeout(function(){ b.textContent=o; },1200); }); });
    var v=card.querySelector("#encVolver"); if(v) v.addEventListener("click", function(){ cerrar(); window.location.href="/"; });
    card.scrollTop = 0;
  }

  // producto: objeto del catálogo. opts: { talla, color, cantidad, precio } (opcional).
  window.abrirEncargo = function(producto, opts){
    if(!producto) return;
    opts = opts || {};
    // NUEVO FLUJO: el encargo es una PÁGINA aparte con 3 pasos (/checkout/?paso=info),
    // ya NO un modal encima del producto. Guardamos los datos del pedido y redirigimos.
    try{
      var _n = (typeof nombreProducto==="function") ? nombreProducto(producto) : (producto.nombre||"Producto");
      var _m = producto.marca || (typeof marcaProducto==="function" ? marcaProducto(producto) : "");
      var _p = Number(opts.precio != null ? opts.precio : (typeof precioVigente==="function" ? precioVigente(producto, false) : (producto.precio||0)));
      var _img = (producto.imagenes && producto.imagenes[0]) || producto.imagen || producto.foto || "";
      var _cot = (typeof necesitaCotizar==="function") ? !!necesitaCotizar(producto) : !(_p > 0);
      sessionStorage.setItem("hausline_encargo", JSON.stringify({
        tipo:"producto",
        producto:{ codigo:producto.codigo, anticipo:(Number(producto.anticipo)>0?Number(producto.anticipo):null), nombre:_n, marca:_m, imagen:_img, precio:_p, cotizar:_cot, demora:(typeof demoraDe==="function" ? demoraDe(producto) : null), prep:(typeof preparacionDe==="function" ? preparacionDe(producto) : null) },
        opts:{ talla:opts.talla||"", color:opts.color||"", cantidad:Math.max(1,parseInt(opts.cantidad,10)||1), envio:(Number(producto.anticipo)>0?"estandar":(opts.envio||"estandar")), precio:_p,
               // "En camino": la entrega es la de la compra que ya viene (no 20 a 25 días).
               enCamino:!!opts.enCamino, llegada:opts.llegada||null },
        // Forma de pago elegida en el producto (botón transferencia / tarjeta).
        metodo: opts.metodo==="tarjeta" ? "tarjeta" : (opts.metodo==="transferencia" ? "transferencia" : null)
      }));
    }catch(e){}
    location.href = "/checkout/?paso=info";
    return;
    // ↓↓↓ código viejo del modal (queda inactivo por el return de arriba) ↓↓↓
    const nombre = (typeof nombreProducto==="function") ? nombreProducto(producto) : (producto.nombre||"Producto");
    const marca = producto.marca || (typeof marcaProducto==="function" ? marcaProducto(producto) : "");
    const precioU = Number(opts.precio != null ? opts.precio : (typeof precioVigente==="function" ? precioVigente(producto, false) : (producto.precio||0)));
    const img = (producto.imagenes && producto.imagenes[0]) || producto.imagen || producto.foto || "";
    const cfg = envioCfg();
    let cant = Math.max(1, parseInt(opts.cantidad,10) || 1);
    const envio = (opts.envio === 'rapido') ? 'rapido' : 'estandar'; // viene del producto (obligatorio)
    let pago = "total";              // 'total' | '50'
    let cupon = null;                // {id, codigo, tipo, valor} si el cliente aplicó un código

    abrir();
    renderForm();

    function recargo(){ return envio === "rapido" ? (Number(cfg.rapido.recargo)||0) * cant : 0; }
    function descuentoCupon(base){ if(!cupon) return 0; const d = cupon.tipo === "porcentaje" ? base * cupon.valor / 100 : Math.min(cupon.valor, base); return Math.round(d * 100) / 100; }
    function calc(){
      const bruto = precioU * cant + recargo();
      const desc = descuentoCupon(bruto);
      const total = Math.max(0, Math.round((bruto - desc) * 100) / 100);
      const ahora = pago === "50" ? Math.round(total * 50) / 100 : total;
      return { bruto, desc, total, ahora };
    }

    function renderForm(){
      const t = calc();
      card.innerHTML = `
        <div class="enc-top"><h3>Encargar producto</h3><button class="enc-x" type="button" aria-label="Cerrar">&times;</button></div>
        ${stepperHTML(1)}
        <div class="enc-prod">
          ${img?`<img src="${esc(img)}" alt="" onerror="this.style.display='none'">`:""}
          <div><div class="nm">${esc(nombre)}</div><div class="mt">${[esc(marca), "Código "+esc(producto.codigo)].filter(Boolean).join(" · ")}</div></div>
        </div>
        <form class="enc-form" novalidate>
          <div class="enc-f"><label>Su nombre completo *</label><input name="nombre" autocomplete="name" placeholder="Ej. María Gómez" required></div>
          <div class="enc-f"><label>WhatsApp *</label><input name="whatsapp" inputmode="tel" autocomplete="tel" placeholder="Ej. 8890 1122" required></div>
          ${ubicacionHTML()}
          <div class="enc-f"><label>Correo (para el seguimiento del pedido)</label><input name="correo" type="email" inputmode="email" autocomplete="email" placeholder="tucorreo@correo.com"></div>
          ${optinHTML()}
          <div class="enc-row">
            <div class="enc-f"><label>Talla / detalle</label><input name="talla" placeholder="Talla o N/A" value="${esc(opts.talla||"")}"></div>
            <div class="enc-f" style="max-width:110px"><label>Cantidad</label><input name="cantidad" type="number" min="1" max="20" value="${cant}"></div>
          </div>

          <p class="enc-sub">¿Cuánto pagas ahora?</p>
          <div class="enc-opts" data-pago>
            <button type="button" class="enc-opt ${pago==='total'?'sel':''}" data-p="total"><b>Pagar todo</b><small>El total completo</small></button>
            <button type="button" class="enc-opt ${pago==='50'?'sel':''}" data-p="50"><b>Abono 50%</b><small>La mitad ahora</small></button>
          </div>

          <div class="enc-f"><label>¿Tiene un código de descuento?</label><div data-cupon>${cuponHTML()}</div></div>
          <div class="enc-total" data-total>${totalHTML(t)}</div>
          <div class="enc-err" data-err></div>
          <button class="enc-btn" type="submit">Continuar con el pago →</button>
          <div class="enc-hint">No se cobra nada en línea. En el siguiente paso elige la cuenta y envía su comprobante. Si no coordina en 24 h, el encargo se cancela solo.</div>
        </form>`;
      card.querySelector(".enc-x").addEventListener("click", cerrar);
      const form = card.querySelector(".enc-form");
      form.cantidad.addEventListener("input", ()=>{ cant = Math.min(20, Math.max(1, parseInt(form.cantidad.value,10)||1)); refrescar(); });
      card.querySelectorAll("[data-pago] .enc-opt").forEach(b=> b.addEventListener("click", ()=>{ pago = b.dataset.p; marcar("[data-pago]", b); refrescar(); }));
      wireCupon();
      wireUbicacion(form);
      form.addEventListener("submit", (e)=>{ e.preventDefault(); enviar(form); });
      card.__talla = opts.talla || "";
      form.talla.addEventListener("input", ()=>{ card.__talla = form.talla.value; });
    }
    function marcar(sel, activo){ card.querySelectorAll(sel+" .enc-opt").forEach(x=>x.classList.remove("sel")); activo.classList.add("sel"); }
    function refrescar(){ const box = card.querySelector("[data-total]"); if(box) box.innerHTML = totalHTML(calc()); }

    // ── Cupón de descuento ─────────────────────────────────────────────────────
    function cuponHTML(){
      if(cupon){
        const et = cupon.tipo === "porcentaje" ? (cupon.valor + "%") : ("US$ " + Number(cupon.valor).toFixed(2));
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid rgba(23,19,16,.28);background:rgba(23,19,16,.06);border-radius:10px"><span>🎟️ <b>${esc(cupon.codigo)}</b> · ${esc(et)}</span><button type="button" data-cup-quitar style="background:none;border:0;color:#8B857B;cursor:pointer;font-weight:700">Quitar</button></div>`;
      }
      return `<div style="display:flex;gap:8px"><input type="text" data-cup-code placeholder="Código (opcional)" autocomplete="off" style="flex:1;text-transform:uppercase"><button type="button" data-cup-aplicar style="padding:0 16px;border-radius:10px;border:1px solid rgba(23,19,16,.4);background:rgba(23,19,16,.1);color:#171310;font-weight:700;cursor:pointer">Aplicar</button></div><div data-cup-err style="display:none;color:#C0392B;font-size:12px;margin-top:6px"></div>`;
    }
    function renderCupon(){ const box = card.querySelector("[data-cupon]"); if(box){ box.innerHTML = cuponHTML(); wireCupon(); } }
    function wireCupon(){
      const box = card.querySelector("[data-cupon]"); if(!box) return;
      const ap = box.querySelector("[data-cup-aplicar]"); if(ap) ap.addEventListener("click", ()=>{ const i = box.querySelector("[data-cup-code]"); aplicarCupon(i ? i.value : ""); });
      const inp = box.querySelector("[data-cup-code]"); if(inp) inp.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); aplicarCupon(inp.value); } });
      const q = box.querySelector("[data-cup-quitar]"); if(q) q.addEventListener("click", ()=>{ cupon = null; renderCupon(); refrescar(); });
    }
    async function aplicarCupon(code){
      code = (code || "").trim();
      if(!code) return;
      const errB = card.querySelector("[data-cup-err]");
      try{
        const t = calc();
        const url = (typeof SUPABASE_URL!=="undefined" ? SUPABASE_URL : "") + "rpc/validar_cupon";
        const res = await fetch(url, { method:"POST", headers:{ "Content-Type":"application/json", "apikey":SUPABASE_ANON_KEY, "Authorization":"Bearer "+SUPABASE_ANON_KEY }, body: JSON.stringify({ p_codigo: code, p_total: t.bruto }) });
        if(!res.ok) throw new Error("HTTP "+res.status);
        const r = await res.json();
        if(!r || !r.valido){ if(errB){ errB.textContent = (r && r.motivo) || "Código no válido."; errB.style.display = "block"; } return; }
        cupon = { id: r.id, codigo: r.codigo, tipo: r.tipo, valor: Number(r.valor) };
        renderCupon(); refrescar();
      }catch(_){ if(errB){ errB.textContent = "No se pudo validar el código."; errB.style.display = "block"; } }
    }

    function totalHTML(t){
      const parcial = pago === "50";
      const envioTxt = envio === "rapido" ? " (incluye envío rápido)" : "";
      const saldo = Math.round((t.total - t.ahora) * 100) / 100;
      const descLines = t.desc > 0 ? `
        <div class="line"><div class="k">Subtotal${esc(envioTxt)}</div><div class="v"><span class="usd">${fmtUSD(t.bruto)}</span></div></div>
        <div class="line"><div class="k hl">Descuento${cupon?" ("+esc(cupon.codigo)+")":""}</div><div class="v"><span class="usd" style="color:#171310">− ${fmtUSD(t.desc)}</span></div></div>` : ``;
      return `
        ${descLines}
        <div class="line"><div class="k">${t.desc>0 ? "Total con descuento" : "Total del pedido"+esc(envioTxt)}</div><div class="v"><span class="usd${parcial?'':' big'}">${fmtUSD(t.total)}</span><div class="nio">≈ ${fmtNIO(cordobas(t.total))}</div></div></div>
        ${parcial ? `
        <div class="line"><div class="k hl">Anticipo (a pagar ahora)</div><div class="v"><span class="usd big">${fmtUSD(t.ahora)}</span><div class="nio">≈ ${fmtNIO(cordobas(t.ahora))}</div></div></div>
        <div class="line"><div class="k">Saldo pendiente</div><div class="v"><span class="usd">${fmtUSD(saldo)}</span><div class="nio">≈ ${fmtNIO(cordobas(saldo))}</div></div></div>` : ``}
        <div class="line"><div class="k">Tiempo estimado</div><div class="v"><span class="tiempo">${esc(cfg[envio].dias)}</span></div></div>`;
    }

    async function enviar(form){
      const err = card.querySelector("[data-err]");
      err.style.display = "none";
      const nombreV = form.nombre.value.trim();
      const wa = form.whatsapp.value.trim();
      const ub = leerUbicacion(form);
      const correo = form.correo.value.trim();
      const talla = form.talla.value.trim();
      cant = Math.min(20, Math.max(1, parseInt(form.cantidad.value,10)||1));
      if(nombreV.length < 2) return mostrarErr("Escribe su nombre completo.");
      if(!/^[0-9+ ()-]{7,25}$/.test(wa)) return mostrarErr("Escribe un WhatsApp válido (solo números).");
      if(!ub.ok) return mostrarErr(ub.errMsg);
      if(correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return mostrarErr("El correo no es válido.");

      const btn = form.querySelector(".enc-btn");
      btn.disabled = true; btn.textContent = "Creando…";
      try{
        const url = (typeof SUPABASE_URL!=="undefined" ? SUPABASE_URL : "") + "rpc/crear_solicitud_publica";
        const res = await (typeof hauslineFetchSolicitud==="function"?hauslineFetchSolicitud:fetch)(url, {
          method: "POST",
          headers: { "Content-Type":"application/json", "apikey": SUPABASE_ANON_KEY, "Authorization": (typeof hauslineAuthHeader==="function"?hauslineAuthHeader():"Bearer "+SUPABASE_ANON_KEY) },
          body: JSON.stringify({
            p_nombre: nombreV, p_whatsapp: wa, p_correo: correo||null, p_ciudad: ub.ciudad||null, p_direccion: ub.direccion,
            p_producto: nombre, p_producto_codigo: producto.codigo||null, p_marca: marca||null,
            p_talla: talla||null, p_color: opts.color||null, p_cantidad: cant, p_precio_unitario: precioU,
            p_envio: envio, p_recargo: recargo(), p_pago: pago, p_imagen: img||null,
            p_cupon_codigo: cupon ? cupon.codigo : null
          })
        });
        if(!res.ok){ throw new Error("HTTP "+res.status); }
        const sol = await res.json();
        suscribir(correo, nombreV, form.optin && form.optin.checked);
        guardarDatosResenaGoogle(String(sol), correo, envio);
        recordarPedido(String(sol), nombre);
        // Paso 2: Pago (dentro del mismo modal, sin redirigir).
        entrarPago({ codigo: String(sol), monto: calc().ahora, nombre: nombreV });
      }catch(ex){
        btn.disabled = false; btn.innerHTML = "Continuar con el pago →";
        mostrarErr("No se pudo crear el encargo. Revise su internet e inténtelo de nuevo.");
      }
      function mostrarErr(m){ err.textContent = m; err.style.display = "block"; }
    }
  };

  // Encargo desde el CARRITO: crea un encargo (SOL) por cada ítem por encargo, con los
  // mismos datos del cliente. Cada ítem ya trae su tipo de envío elegido.
  window.abrirEncargoCarrito = function(items){
    items = (items||[]).filter(it => it && !it.entregaInmediata);
    if(!items.length){ if(typeof enviarPedidoWhatsApp==="function") enviarPedidoWhatsApp(); return; }
    // NUEVO FLUJO: el encargo del carrito también va a la PÁGINA /checkout/?paso=info.
    try{
      sessionStorage.setItem("hausline_encargo", JSON.stringify({
        tipo:"carrito",
        items: items.map(function(it){ var _pr=(typeof buscarProducto==="function") ? buscarProducto(it.codigo) : null; return { codigo:it.codigo, anticipo:(_pr && Number(_pr.anticipo)>0)?Number(_pr.anticipo):null, nombre:it.nombre, marca:it.marca, imagen:it.imagen, precioUnitario:it.precioUnitario, cantidad:it.cantidad, talla:it.talla, color:it.color, envio:it.envio, demora:(_pr && typeof demoraDe==="function") ? demoraDe(_pr) : null, prep:(_pr && typeof preparacionDe==="function") ? preparacionDe(_pr) : null }; })
      }));
    }catch(e){}
    location.href = "/checkout/?paso=info";
    return;
    // ↓↓↓ código viejo del modal (queda inactivo por el return de arriba) ↓↓↓
    let pago = "total";
    let cupon = null;                // {id, codigo, tipo, valor} si aplicó un código al carrito
    abrir();
    renderForm();

    function recargoItem(it){ return (it.envio === 'rapido' && typeof HAUSLINE_ENVIO!=='undefined') ? (Number(HAUSLINE_ENVIO.rapido.recargo)||0) * (Number(it.cantidad)||1) : 0; }
    function descuentoCupon(base){ if(!cupon) return 0; const d = cupon.tipo === "porcentaje" ? base * cupon.valor / 100 : Math.min(cupon.valor, base); return Math.round(d * 100) / 100; }
    function calc(){
      let bruto = 0;
      for(const it of items) bruto += (Number(it.precioUnitario)||0) * (Number(it.cantidad)||1) + recargoItem(it);
      bruto = Math.round(bruto*100)/100;
      const desc = descuentoCupon(bruto);
      const total = Math.max(0, Math.round((bruto - desc) * 100) / 100);
      return { bruto, desc, total, ahora: pago==='50' ? Math.round(total*50)/100 : total };
    }
    function totalHTML(t){
      const parcial = pago==='50';
      const saldo = Math.round((t.total - t.ahora) * 100) / 100;
      const cfg = envioCfg();
      const dias = items.some(it=>it.envio==='rapido') ? cfg.rapido.dias : cfg.estandar.dias;
      const descLines = t.desc > 0 ? `<div class="line"><div class="k">Subtotal</div><div class="v"><span class="usd">${fmtUSD(t.bruto)}</span></div></div>
        <div class="line"><div class="k hl">Descuento${cupon?" ("+esc(cupon.codigo)+")":""}</div><div class="v"><span class="usd" style="color:#171310">− ${fmtUSD(t.desc)}</span></div></div>` : ``;
      return `${descLines}<div class="line"><div class="k">${t.desc>0?"Total con descuento":"Total del pedido"}</div><div class="v"><span class="usd${parcial?'':' big'}">${fmtUSD(t.total)}</span><div class="nio">≈ ${fmtNIO(cordobas(t.total))}</div></div></div>
        ${parcial?`
        <div class="line"><div class="k hl">Anticipo (a pagar ahora)</div><div class="v"><span class="usd big">${fmtUSD(t.ahora)}</span><div class="nio">≈ ${fmtNIO(cordobas(t.ahora))}</div></div></div>
        <div class="line"><div class="k">Saldo pendiente</div><div class="v"><span class="usd">${fmtUSD(saldo)}</span><div class="nio">≈ ${fmtNIO(cordobas(saldo))}</div></div></div>`:``}
        <div class="line"><div class="k">Tiempo estimado</div><div class="v"><span class="tiempo">${esc(dias)}</span></div></div>`;
    }
    function renderForm(){
      const lista = items.map(it => `<div class="enc-cart-it"><div><b>${esc(it.nombre)}</b><small>${[esc(it.marca), it.talla?('Talla '+esc(it.talla)):'', '×'+(it.cantidad||1)].filter(Boolean).join(' · ')}${it.envio==='rapido'?' · Rápido':''}</small></div><span class="mono">${fmtUSD((Number(it.precioUnitario)||0)*(it.cantidad||1)+recargoItem(it))}</span></div>`).join("");
      card.innerHTML = `
        <div class="enc-top"><h3>Encargar su carrito</h3><button class="enc-x" type="button" aria-label="Cerrar">&times;</button></div>
        ${stepperHTML(1)}
        <div class="enc-cart">${lista}</div>
        <form class="enc-form" novalidate>
          <div class="enc-f"><label>Su nombre completo *</label><input name="nombre" autocomplete="name" placeholder="Ej. María Gómez" required></div>
          <div class="enc-f"><label>WhatsApp *</label><input name="whatsapp" inputmode="tel" autocomplete="tel" placeholder="Ej. 8890 1122" required></div>
          ${ubicacionHTML()}
          <div class="enc-f"><label>Correo (para el seguimiento)</label><input name="correo" type="email" inputmode="email" placeholder="tucorreo@correo.com"></div>
          ${optinHTML()}
          <p class="enc-sub">¿Cuánto pagas ahora?</p>
          <div class="enc-opts" data-pago>
            <button type="button" class="enc-opt ${pago==='total'?'sel':''}" data-p="total"><b>Pagar todo</b><small>El total completo</small></button>
            <button type="button" class="enc-opt ${pago==='50'?'sel':''}" data-p="50"><b>Abono 50%</b><small>La mitad ahora</small></button>
          </div>
          <div class="enc-f"><label>¿Tiene un código de descuento?</label><div data-cupon>${cuponHTML()}</div></div>
          <div class="enc-total" data-total>${totalHTML(calc())}</div>
          <div class="enc-err" data-err></div>
          <button class="enc-btn" type="submit">Continuar con el pago →</button>
          <div class="enc-hint">No se cobra nada en línea. En el siguiente paso elige la cuenta y envía su comprobante. Si no coordina en 24 h, se cancela solo.</div>
        </form>`;
      card.querySelector(".enc-x").addEventListener("click", cerrar);
      const form = card.querySelector(".enc-form");
      card.querySelectorAll("[data-pago] .enc-opt").forEach(b=> b.addEventListener("click", ()=>{ pago = b.dataset.p; card.querySelectorAll("[data-pago] .enc-opt").forEach(x=>x.classList.remove("sel")); b.classList.add("sel"); const box=card.querySelector("[data-total]"); if(box) box.innerHTML = totalHTML(calc()); }));
      wireCupon();
      wireUbicacion(form);
      form.addEventListener("submit", (e)=>{ e.preventDefault(); enviar(form); });
    }
    function refrescarTotal(){ const box = card.querySelector("[data-total]"); if(box) box.innerHTML = totalHTML(calc()); }
    function cuponHTML(){
      if(cupon){
        const et = cupon.tipo === "porcentaje" ? (cupon.valor + "%") : ("US$ " + Number(cupon.valor).toFixed(2));
        return `<div style="display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border:1px solid rgba(23,19,16,.28);background:rgba(23,19,16,.06);border-radius:10px"><span>🎟️ <b>${esc(cupon.codigo)}</b> · ${esc(et)}</span><button type="button" data-cup-quitar style="background:none;border:0;color:#8B857B;cursor:pointer;font-weight:700">Quitar</button></div>`;
      }
      return `<div style="display:flex;gap:8px"><input type="text" data-cup-code placeholder="Código (opcional)" autocomplete="off" style="flex:1;text-transform:uppercase"><button type="button" data-cup-aplicar style="padding:0 16px;border-radius:10px;border:1px solid rgba(23,19,16,.4);background:rgba(23,19,16,.1);color:#171310;font-weight:700;cursor:pointer">Aplicar</button></div><div data-cup-err style="display:none;color:#C0392B;font-size:12px;margin-top:6px"></div>`;
    }
    function renderCupon(){ const box = card.querySelector("[data-cupon]"); if(box){ box.innerHTML = cuponHTML(); wireCupon(); } }
    function wireCupon(){
      const box = card.querySelector("[data-cupon]"); if(!box) return;
      const ap = box.querySelector("[data-cup-aplicar]"); if(ap) ap.addEventListener("click", ()=>{ const i = box.querySelector("[data-cup-code]"); aplicarCupon(i ? i.value : ""); });
      const inp = box.querySelector("[data-cup-code]"); if(inp) inp.addEventListener("keydown", (e)=>{ if(e.key === "Enter"){ e.preventDefault(); aplicarCupon(inp.value); } });
      const q = box.querySelector("[data-cup-quitar]"); if(q) q.addEventListener("click", ()=>{ cupon = null; renderCupon(); refrescarTotal(); });
    }
    async function aplicarCupon(code){
      code = (code || "").trim(); if(!code) return;
      const errB = card.querySelector("[data-cup-err]");
      try{
        const t = calc();
        const url = (typeof SUPABASE_URL!=="undefined" ? SUPABASE_URL : "") + "rpc/validar_cupon";
        const res = await fetch(url, { method:"POST", headers:{ "Content-Type":"application/json", "apikey":SUPABASE_ANON_KEY, "Authorization":"Bearer "+SUPABASE_ANON_KEY }, body: JSON.stringify({ p_codigo: code, p_total: t.bruto }) });
        if(!res.ok) throw new Error("HTTP "+res.status);
        const r = await res.json();
        if(!r || !r.valido){ if(errB){ errB.textContent = (r && r.motivo) || "Código no válido."; errB.style.display = "block"; } return; }
        cupon = { id: r.id, codigo: r.codigo, tipo: r.tipo, valor: Number(r.valor) };
        renderCupon(); refrescarTotal();
      }catch(_){ if(errB){ errB.textContent = "No se pudo validar el código."; errB.style.display = "block"; } }
    }
    async function enviar(form){
      const err = card.querySelector("[data-err]"); err.style.display="none";
      function showErr(m){ err.textContent=m; err.style.display="block"; }
      const nombre = form.nombre.value.trim(), wa = form.whatsapp.value.trim(), correo = form.correo.value.trim();
      const ub = leerUbicacion(form);
      if(nombre.length<2) return showErr("Escribe su nombre completo.");
      if(!/^[0-9+ ()-]{7,25}$/.test(wa)) return showErr("Escribe un WhatsApp válido (solo números).");
      if(!ub.ok) return showErr(ub.errMsg);
      if(correo && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) return showErr("El correo no es válido.");
      const btn = form.querySelector(".enc-btn"); btn.disabled=true; btn.textContent="Creando…";
      // TODO el carrito se crea en UNA sola llamada atómica que devuelve UN código de grupo
      // (SOL-####), el único que ve el cliente. Así no se pierden productos si algo falla a
      // mitad, y el pedido es una sola orden con varios productos.
      const url = (typeof SUPABASE_URL!=="undefined"?SUPABASE_URL:"") + "rpc/crear_solicitud_carrito";
      try{
        const envioCarrito = items.some(function(it){ return it.envio === "rapido"; }) ? "rapido" : "estandar";
        const payloadItems = items.map(function(it){
          return { producto: it.nombre, producto_codigo: it.codigo||null, marca: it.marca||null, talla: it.talla||null,
            color: it.color||null, cantidad: it.cantidad||1, precio_unitario: it.precioUnitario||0,
            recargo: recargoItem(it), envio: it.envio==='rapido'?'rapido':'estandar', imagen: it.imagen||null };
        });
        const res = await (typeof hauslineFetchSolicitud==="function"?hauslineFetchSolicitud:fetch)(url, { method:"POST", headers:{ "Content-Type":"application/json", "apikey":SUPABASE_ANON_KEY, "Authorization":(typeof hauslineAuthHeader==="function"?hauslineAuthHeader():"Bearer "+SUPABASE_ANON_KEY) },
          body: JSON.stringify({ p_nombre:nombre, p_whatsapp:wa, p_correo:correo||null, p_ciudad:ub.ciudad||null, p_direccion:ub.direccion,
            p_envio: envioCarrito, p_pago: pago, p_cupon_codigo: cupon ? cupon.codigo : null, p_items: payloadItems }) });
        if(!res.ok) throw new Error("HTTP "+res.status);
        const grupo = String(await res.json());
        if(typeof vaciarCarrito==="function") vaciarCarrito();
        suscribir(correo, nombre, form.optin && form.optin.checked);
        guardarDatosResenaGoogle(grupo, correo, envioCarrito);
        recordarPedido([grupo], items.length === 1 ? items[0].nombre : "Su carrito");
        // Paso 2: Pago (dentro del mismo modal, sin redirigir).
        entrarPago({ codigo: grupo, monto: calc().ahora, nombre: nombre });
      }catch(ex){ btn.disabled=false; btn.innerHTML="Continuar con el pago →"; showErr("No se pudo crear el encargo. Revise su internet e inténtelo de nuevo."); }
    }
  };
})();
