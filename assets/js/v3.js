/* Unitec, site v3. Faixa de indicadores, cabeçalho, pivô do método, formulário da conversa, filtros da Unitec News,
   o fio do manifesto e a carga sob demanda do three.js (fundo vivo da abertura e mapa).
   Sem JS, com "reduzir movimento" ou sem WebGL, a página fica parada e completa. */
(() => {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const aqui = document.currentScript ? document.currentScript.src : location.href;
  const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const estreito = () => matchMedia('(max-width: 760px)').matches;
  const br = (v, c) => v.toLocaleString('pt-BR', { minimumFractionDigits: c, maximumFractionDigits: c });

  /* ---------------- O fio vermelho das curvas vai até o fim em qualquer largura (01/12/2026) ----------------
     As curvas esticam o desenho (preserveAspectRatio="none") e o traço não engrossa (non-scaling-stroke). Nessa
     combinação, o navegador mede o tracejado pelo comprimento do desenho, não pelo da tela: em monitor largo o fio
     parava no meio. Aqui o pathLength de cada fio é recalibrado para o comprimento real na tela. */
  const calibraFio = (svg) => {
    const vb = svg.viewBox && svg.viewBox.baseVal;
    const w = svg.clientWidth, h = svg.clientHeight;
    if (!vb || !vb.width || !w || !h) return;
    const sx = w / vb.width, sy = h / vb.height;
    $$('path[data-fio-medido], path[pathLength]', svg).forEach((p) => {
      if (!p.dataset.fioMedido) p.dataset.fioMedido = p.getAttribute('pathLength') || '1';
      const L = p.getTotalLength();
      if (!L) return;
      let tela = 0, ant = p.getPointAtLength(0);
      for (let i = 1; i <= 120; i++) {
        const q = p.getPointAtLength((L * i) / 120);
        tela += Math.hypot((q.x - ant.x) * sx, (q.y - ant.y) * sy);
        ant = q;
      }
      if (tela) p.setAttribute('pathLength', String((Number(p.dataset.fioMedido) * L) / tela));
    });
  };
  const curvas = $$('svg[preserveAspectRatio="none"]').filter((s) => s.querySelector('path[pathLength]'));
  if (curvas.length) {
    const ro = 'ResizeObserver' in window ? new ResizeObserver((es) => es.forEach((e) => calibraFio(e.target))) : null;
    curvas.forEach((s) => { calibraFio(s); if (ro) ro.observe(s); });
  }

  /* ---------------- Faixa de indicadores ---------------- */
  const faixa = $('[data-faixa]');
  const pausaF = $('[data-faixa-pausa]');
  if (faixa && pausaF) {
    pausaF.addEventListener('click', () => {
      const parada = faixa.classList.toggle('parada');
      pausaF.setAttribute('aria-pressed', String(parada));
      $('use', pausaF).setAttribute('href', parada ? '#i-play' : '#i-pausa');
      $('[data-faixa-pausa-rotulo]', pausaF).textContent = parada ? 'Continuar os indicadores' : 'Pausar os indicadores';
    });
  }
  // A faixa nasce com os números da geração do site; no navegador, o dólar e o tempo das praças se atualizam.
  async function faixaAoVivo() {
    if (!faixa) return;
    try {
      const hoje = new Date(), ini = new Date(hoje.getTime() - 12 * 864e5);
      const mdy = (d) => `${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}-${d.getFullYear()}`;
      const url = `https://olinda.bcb.gov.br/olinda/servico/PTAX/versao/v1/odata/CotacaoDolarPeriodo(dataInicial=@dataInicial,dataFinalCotacao=@dataFinalCotacao)?@dataInicial='${mdy(ini)}'&@dataFinalCotacao='${mdy(hoje)}'&$format=json&$select=cotacaoVenda,dataHoraCotacao`;
      const r = await fetch(url, { cache: 'no-store' });
      if (r.ok) {
        const v = (await r.json()).value || [];
        if (v.length >= 2) {
          const a = v[v.length - 1], b = v[v.length - 2], dv = (a.cotacaoVenda / b.cotacaoVenda - 1) * 100;
          $$('[data-faixa-vivo="dolar"]').forEach((li) => {
            $('[data-faixa-valor]', li).textContent = `R$ ${br(a.cotacaoVenda, 4)}`;
            const fonte = $('.u-faixa__fonte', li);
            if (fonte) fonte.textContent = `Banco Central, ${a.dataHoraCotacao.slice(8, 10)}/${a.dataHoraCotacao.slice(5, 7)}`;
            const vr = $('[data-faixa-var]', li);
            if (vr && Math.abs(dv) >= 0.005) {
              vr.className = `u-faixa__var ${dv > 0 ? 'u-faixa__var--sobe' : 'u-faixa__var--desce'} tab`;
              vr.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${dv > 0 ? 'sobe' : 'desce'}"></use></svg><span class="sr">${dv > 0 ? 'subiu' : 'caiu'}</span>${br(Math.abs(dv), 2)}%`;
            }
          });
        }
      }
    } catch (e) { /* fica o valor da geração */ }
    try {
      const itens = $$('[data-faixa-tempo]', $('.u-faixa__lista'));
      if (!itens.length) return;
      const lat = itens.map((li) => li.dataset.lat).join(','), lon = itens.map((li) => li.dataset.lon).join(',');
      const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m&daily=precipitation_probability_max&forecast_days=1&timezone=America%2FSao_Paulo`);
      if (!r.ok) return;
      let d = await r.json(); if (!Array.isArray(d)) d = [d];
      itens.forEach((li, i) => {
        const p = d[i]; if (!p) return;
        $$(`[data-faixa-tempo="${li.dataset.faixaTempo}"]`).forEach((el) => {
          $('[data-faixa-temp]', el).textContent = `${Math.round(p.current.temperature_2m)}°`;
          const prob = p.daily && p.daily.precipitation_probability_max ? p.daily.precipitation_probability_max[0] : null;
          if (prob != null) $('[data-faixa-chuva]', el).textContent = `chuva ${prob}% hoje`;
        });
      });
    } catch (e) { /* fica o valor da geração */ }
  }
  if (document.readyState === 'complete') faixaAoVivo(); else addEventListener('load', () => setTimeout(faixaAoVivo, 600));

  /* ---------------- Cabeçalho: sai ao descer, volta ao subir; a faixa fica ---------------- */
  const topo = $('[data-topo]');
  let ultimoY = scrollY, pedido = false;
  function cabecalho() {
    pedido = false;
    if (!topo) return;
    const y = scrollY;
    if (y > 360 && y > ultimoY + 6) topo.classList.add('u-topo--oculto');
    else if (y < ultimoY - 6 || y <= 360) topo.classList.remove('u-topo--oculto');
    ultimoY = y;
  }
  addEventListener('scroll', () => { if (!pedido) { pedido = true; requestAnimationFrame(cabecalho); } }, { passive: true });
  topo && topo.addEventListener('focusin', () => topo.classList.remove('u-topo--oculto'));

  /* ---------------- Pivô do método: o braço gira sempre no mesmo sentido, como um pivô ---------------- */
  const pivo = $('[data-pivo]');
  if (pivo) {
    const abas = $$('[data-etapa]', pivo);
    const paineis = abas.map((a) => document.getElementById(a.getAttribute('aria-controls')));
    const braco = $('[data-pivo-braco]', pivo);
    const nos = $$('[data-no]', pivo);
    const frentes = $$('[data-frente]', pivo);
    // quais frentes cuidam de cada etapa: o próprio painel diz (links de "Quem cuida")
    const cuida = paineis.map((p) => $$('.u-etapa__frentes a', p).map((a) => a.getAttribute('href').split('/').filter(Boolean).pop()));
    const regado = $('[data-pivo-regado]', pivo);
    let atual = 0, angulo = 0, relogio = null, mexeu = false, molhado = 0;
    // a área por onde o braço passou fica tingida, como a água do pivô; depois da volta completa, recomeça do zero
    function rega(ate) {
      if (!regado) return;
      let v = ate % 360;
      if (v === 0 && ate > 0) v = 360;
      const recomeca = () => {
        regado.classList.add('sem-transicao');
        regado.style.strokeDasharray = '0 360';
        regado.getBoundingClientRect();
        regado.classList.remove('sem-transicao');
        regado.style.strokeDasharray = `${v} 360`;
      };
      if (v < molhado) {
        if (molhado < 360) { regado.style.strokeDasharray = '360 360'; setTimeout(recomeca, reduz ? 0 : 650); }
        else recomeca();
      } else {
        regado.style.strokeDasharray = `${v} 360`;
      }
      molhado = v;
    }
    function ir(i, foco) {
      const passos = ((i - atual) % 4 + 4) % 4;
      angulo += passos * 90; atual = i;
      braco && braco.style.setProperty('--ang', `${angulo}deg`);
      rega(angulo);
      abas.forEach((a, k) => { a.setAttribute('aria-selected', String(k === i)); a.tabIndex = k === i ? 0 : -1; });
      paineis.forEach((p, k) => { p.hidden = k !== i; });
      nos.forEach((n, k) => n.classList.toggle('ativo', k === i));
      frentes.forEach((f) => f.classList.toggle('ativa', cuida[i].includes(f.dataset.frente)));
      if (foco) abas[i].focus();
    }
    const parar = () => { mexeu = true; clearInterval(relogio); relogio = null; };
    abas.forEach((a, k) => {
      a.addEventListener('click', () => { parar(); ir(k); });
      a.addEventListener('keydown', (e) => {
        const n = abas.length;
        const alvo = { ArrowRight: (k + 1) % n, ArrowLeft: (k - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
        if (alvo === undefined) return;
        e.preventDefault(); parar(); ir(alvo, true);
      });
    });
    ir(0);
    if (!reduz && 'IntersectionObserver' in window) {
      new IntersectionObserver((es) => {
        const ve = es.some((e) => e.isIntersecting);
        if (ve && !relogio && !mexeu) relogio = setInterval(() => ir((atual + 1) % 4), 5600);
        if (!ve && relogio) { clearInterval(relogio); relogio = null; }
      }, { threshold: 0.45 }).observe($('.u-pivo', pivo) || pivo);
    }
  }

  /* ---------------- A conversa: o formulário vira mensagem pronta no WhatsApp ---------------- */
  $$('[data-conversa]').forEach((form) => {
    const assunto = $('[data-conversa-assunto]', form), msg = $('[data-conversa-msg]', form);
    let escreveu = false;
    msg.addEventListener('input', () => { escreveu = true; });
    // o assunto vem de cartões (rádio); o menu suspenso antigo continua funcionando se voltar
    assunto.addEventListener('change', (e) => {
      if (escreveu) return;
      const alvo = e.target.matches('input[type=radio]') ? e.target : (assunto.selectedOptions || [])[0];
      if (alvo) msg.value = alvo.dataset.msg || '';
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const nome = $('[data-conversa-nome]', form).value.trim();
      const tel = $('[data-conversa-tel]', form).value.trim();
      let texto = msg.value.trim() || 'Olá, Unitec. Vim pelo site e quero conversar com vocês.';
      if (nome) texto = /^Olá, Unitec\./.test(texto) ? texto.replace(/^Olá, Unitec\./, `Olá, Unitec. Aqui é ${nome}.`) : `${nome}: ${texto}`;
      if (tel) texto += `\nMeu telefone: ${tel}`;
      window.open(`https://wa.me/${form.dataset.numero}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
    });
  });

  /* ---------------- Unitec News: filtro por editoria (o endereço guarda a escolha) ---------------- */
  const filtros = $$('[data-filtro]');
  if (filtros.length) {
    // só a lista filtra; as manchetes do alto ficam. Em "Todas", a lista não repete o que já está nas manchetes
    const materias = $$('.u-cartoes-news [data-ed], .u-lista-news [data-ed]');
    const vazio = $('[data-filtro-vazio]');
    function filtra(id, empurra) {
      filtros.forEach((f) => f.setAttribute('aria-pressed', String(f.dataset.filtro === id)));
      let n = 0;
      materias.forEach((m) => {
        const ve = id === 'todas' ? !m.hasAttribute('data-na-capa') : m.dataset.ed === id;
        m.hidden = !ve; if (ve) n++;
      });
      if (vazio) vazio.hidden = n > 0;
      if (empurra) {
        const u = new URL(location.href);
        if (id === 'todas') u.searchParams.delete('editoria'); else u.searchParams.set('editoria', id);
        history.replaceState(null, '', u);
      }
    }
    filtros.forEach((f) => f.addEventListener('click', () => filtra(f.dataset.filtro, true)));
    const inicial = new URLSearchParams(location.search).get('editoria');
    filtra(inicial && filtros.some((f) => f.dataset.filtro === inicial) ? inicial : 'todas', false);
  }

  /* ---------------- Frases que se montam: palavra por palavra, com foco e subida (01/12/2026) ---------------- */
  // cada palavra vira um span com o índice; o leitor de tela lê a frase inteira pelo aria-label
  $$('[data-palavras]').forEach((el) => {
    if (reduz) return;
    let i = 0;
    const parte = (no) => {
      [...no.childNodes].forEach((c) => {
        if (c.nodeType === 3) {
          const frag = document.createDocumentFragment();
          c.textContent.split(/(\s+)/).forEach((t) => {
            if (!t) return;
            if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(t)); return; }
            const s = document.createElement('span');
            s.className = 'u-pal'; s.setAttribute('aria-hidden', 'true'); s.style.setProperty('--i', i++); s.textContent = t;
            frag.appendChild(s);
          });
          c.replaceWith(frag);
        } else if (c.nodeType === 1) parte(c);
      });
    };
    const texto = el.textContent.replace(/\s+/g, ' ').trim();
    parte(el);
    const sr = document.createElement('span');
    sr.className = 'sr'; sr.textContent = texto;
    el.appendChild(sr);
    el.classList.add('u-palavras');
    if (el.closest('[data-crede-frase]')) return;   // na prévia do manifesto, quem acende é a rolagem
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (e.isIntersecting) { (window.unitecFontes || Promise.resolve()).then(() => el.classList.add('acesa')); io.disconnect(); }
    }), { threshold: 0.4 });
    io.observe(el);
  });

  /* ---------------- O que a Unitec acredita: a tela fica e a rolagem monta as quatro frases ---------------- */
  const crede = $('[data-crede]');
  let relevoCtl = null;
  if (crede && !reduz) {
    crede.classList.add('vivo');
    const frases = $$('[data-crede-frase]', crede);
    let pedidoC = false, ultimoI = -1;
    function quadroCrede() {
      pedidoC = false;
      const r = crede.getBoundingClientRect();
      const total = Math.max(1, r.height - innerHeight);
      const p = Math.min(1, Math.max(0, -r.top / total));
      crede.style.setProperty('--p', p.toFixed(4));
      const i = Math.min(frases.length - 1, Math.floor(p * frases.length * 0.999));
      if (i !== ultimoI) {
        frases.forEach((f, k) => {
          f.classList.toggle('ativa', k === i);
          f.classList.toggle('passou', k < i);
          const g = $('[data-palavras]', f);
          if (g) g.classList.toggle('acesa', k === i);
        });
        ultimoI = i;
        crede.dataset.i = String(i);
      }
      if (relevoCtl) relevoCtl.progresso(p);
    }
    addEventListener('scroll', () => { if (!pedidoC) { pedidoC = true; requestAnimationFrame(quadroCrede); } }, { passive: true });
    addEventListener('resize', quadroCrede);
    quadroCrede();
  }

  /* ---------------- O que fazemos: o desenho da fazenda acende a camada que está sendo lida ---------------- */
  const camadas = $('[data-camadas]');
  if (camadas) {
    const itens = $$('[data-camada]', camadas);
    const placas = $$('[data-placa]', camadas);
    const marcas = $$('[data-marca]', camadas);
    camadas.classList.add('vivo');
    const ativa = (i) => {
      itens.forEach((el, k) => el.classList.toggle('ativa', k === i));
      placas.forEach((el, k) => el.classList.toggle('ativa', k === i));
      marcas.forEach((el, k) => { el.classList.toggle('ativa', k === i); el.classList.toggle('passou', k < i); });
    };
    ativa(0);
    const io = new IntersectionObserver((es) => {
      es.forEach((e) => { if (e.isIntersecting) ativa(Number(e.target.dataset.camada)); });
    }, { rootMargin: '-45% 0px -45% 0px' });
    itens.forEach((el) => io.observe(el));
  }

  /* ================= Detalhes de cuidado (01/12/2026: uizze, raivcoo e a ideia do Personalité) ================= */

  // Copiar com um toque: o valor vai para a área de transferência e o botão confirma
  $$('[data-copiar]').forEach((bt) => bt.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(bt.dataset.copiar); } catch (e) {
      const t = document.createElement('textarea'); t.value = bt.dataset.copiar; document.body.appendChild(t); t.select();
      try { document.execCommand('copy'); } catch (x) {} t.remove();
    }
    bt.classList.add('copiou'); clearTimeout(bt._t); bt._t = setTimeout(() => bt.classList.remove('copiou'), 1800);
  }));

  // Filtros da Unitec News: a pílula marinho desliza até a editoria escolhida
  $$('.u-filtros').forEach((grupo) => {
    const pilula = document.createElement('span');
    pilula.className = 'u-filtros__pilula'; pilula.setAttribute('aria-hidden', 'true');
    grupo.prepend(pilula); grupo.classList.add('com-pilula');
    const poe = () => {
      const at = $('[aria-pressed="true"]', grupo);
      if (!at) return;
      pilula.style.width = `${at.offsetWidth}px`; pilula.style.height = `${at.offsetHeight}px`;
      pilula.style.transform = `translate(${at.offsetLeft}px, ${at.offsetTop}px)`;
    };
    new MutationObserver(poe).observe(grupo, { attributes: true, subtree: true, attributeFilter: ['aria-pressed'] });
    addEventListener('resize', poe); poe();
    requestAnimationFrame(() => grupo.classList.add('pronta'));
  });

  // A palavra que troca dentro da pílula (o imposto, o caixa, a terra, a sucessão)
  $$('[data-pilula]').forEach((p) => {
    const itens = $$('.u-pilula__item', p);
    const largura = () => { const a = $('.u-pilula__item.ativo', p); if (a) p.style.width = `${a.scrollWidth}px`; };
    largura(); addEventListener('resize', largura);
    if (reduz || itens.length < 2) return;
    let i = 0;
    setInterval(() => {
      if (document.hidden) return;
      itens[i].classList.remove('ativo'); itens[i].classList.add('saiu');
      const velho = itens[i]; setTimeout(() => velho.classList.remove('saiu'), 700);
      i = (i + 1) % itens.length;
      itens[i].classList.add('ativo'); largura();
    }, 2600);
  });

  // Os dois regimes trocando de lugar, ano a ano, conforme a linha da reforma passa pela tela
  const regimes = $('[data-regimes]');
  if (regimes) {
    // parte do imposto de hoje que ainda vale, por ano (LC 214/2025)
    const anos = [2026, 2027, 2028, 2029, 2030, 2031, 2032, 2033];
    const fed = [100, 0, 0, 0, 0, 0, 0, 0];
    const est = [100, 100, 100, 90, 80, 70, 60, 0];
    const ano = $('[data-regimes-ano]', regimes);
    const vf = $('[data-regime-velho="fed"]', regimes), ve = $('[data-regime-velho="est"]', regimes);
    const poe = (k) => { ano.textContent = anos[k]; vf.style.width = `${fed[k]}%`; ve.style.width = `${est[k]}%`; };
    if (reduz) { poe(anos.length - 1); ano.textContent = '2026 → 2033'; }
    else {
      let pedido = false;
      const quadro = () => {
        pedido = false;
        const r = regimes.getBoundingClientRect();
        const p = Math.min(1, Math.max(0, (innerHeight * 0.85 - r.top) / (innerHeight * 0.6)));
        poe(Math.min(anos.length - 1, Math.floor(p * anos.length)));
      };
      addEventListener('scroll', () => { if (!pedido) { pedido = true; requestAnimationFrame(quadro); } }, { passive: true });
      quadro();
    }
  }

  // Como começa: os cartões entram um a um e o fio vermelho liga ao próximo
  $$('[data-comeca]').forEach((lista) => {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { lista.classList.add('ligado'); io.disconnect(); } }), { threshold: 0.35 });
    io.observe(lista);
  });

  // Termos técnicos explicados na hora (notícias e guias): a primeira vez que o termo aparece vira um botão com a definição
  const dadosGlossario = $('#dados-glossario');
  const prosa = $('.prosa');
  if (dadosGlossario && prosa) {
    const termos = JSON.parse(dadosGlossario.textContent);
    let id = 0;
    const balao = document.createElement('div');
    balao.className = 'u-termo-balao'; balao.setAttribute('role', 'tooltip'); balao.id = 'u-termo-balao'; balao.hidden = true;
    document.body.appendChild(balao);
    let aberto = null;
    const fecha = () => { if (aberto) aberto.setAttribute('aria-expanded', 'false'); aberto = null; balao.hidden = true; };
    const abre = (bt) => {
      if (aberto === bt) return fecha();
      fecha(); aberto = bt; bt.setAttribute('aria-expanded', 'true');
      balao.innerHTML = `<b>${bt.dataset.termo}</b>${bt.dataset.texto}`;
      balao.hidden = false;
      const r = bt.getBoundingClientRect();
      const w = Math.min(320, innerWidth - 32);
      balao.style.width = `${w}px`;
      balao.style.left = `${Math.min(innerWidth - w - 16, Math.max(16, r.left + r.width / 2 - w / 2)) + scrollX}px`;
      balao.style.top = `${r.bottom + scrollY + 10}px`;
    };
    termos.forEach((t) => {
      const re = new RegExp(`(^|[^\\p{L}\\d])(${t.termo.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})(?=[^\\p{L}\\d]|$)`, 'iu');
      const anda = document.createTreeWalker(prosa, NodeFilter.SHOW_TEXT, {
        acceptNode: (n) => (n.parentElement.closest('a,button,h1,h2,h3,code') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT),
      });
      let no;
      while ((no = anda.nextNode())) {
        const m = re.exec(no.textContent);
        if (!m) continue;
        const ini = m.index + m[1].length;
        const depois = no.splitText(ini);
        depois.splitText(m[2].length);
        const bt = document.createElement('button');
        bt.type = 'button'; bt.className = 'u-termo'; bt.textContent = depois.textContent;
        bt.dataset.termo = t.termo; bt.dataset.texto = t.texto;
        bt.setAttribute('aria-expanded', 'false'); bt.setAttribute('aria-describedby', 'u-termo-balao');
        bt.id = `termo-${id++}`;
        depois.replaceWith(bt);
        bt.addEventListener('click', (e) => { e.stopPropagation(); abre(bt); });
        break;
      }
    });
    document.addEventListener('click', (e) => { if (!balao.contains(e.target)) fecha(); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') fecha(); });
    addEventListener('resize', fecha);
  }

  // WhatsApp com contexto: a mensagem padrão já diz de qual página a pessoa veio
  if (!document.body.classList.contains('u-home')) {
    const pagina = (document.title.split('·')[0] || '').trim();
    const padrao = 'Olá, Unitec. Vim pelo site e quero conversar com vocês.';
    if (pagina) $$('a[data-whats]').forEach((a) => {
      try {
        const u = new URL(a.href);
        if (u.searchParams.get('text') !== padrao) return;
        u.searchParams.set('text', `Olá, Unitec. Vim pelo site, pela página "${pagina}", e quero conversar com vocês.`);
        a.href = u.toString();
      } catch (e) {}
    });
  }

  /* ---------------- Números que contam ao aparecer (o valor final já está no HTML) ---------------- */
  const contadores = $$('[data-conta]');
  if (contadores.length && !reduz && 'IntersectionObserver' in window) {
    const fmt = (v) => Math.round(v).toLocaleString('pt-BR');
    const io = new IntersectionObserver((es) => es.forEach((e) => {
      if (!e.isIntersecting) return;
      io.unobserve(e.target);
      const el = e.target, fim = Number(el.dataset.conta), dur = fim > 99 ? 2200 : 1500, ini = performance.now();
      const anda = (agora) => {
        const t = Math.min(1, (agora - ini) / dur);
        el.textContent = fmt(fim * (t === 1 ? 1 : 1 - Math.pow(2, -10 * t)));
        if (t < 1) requestAnimationFrame(anda);
      };
      el.textContent = '0';
      requestAnimationFrame(anda);
    }), { threshold: 0.6 });
    contadores.forEach((c) => io.observe(c));
  }

  /* ---------------- Unitec News no WhatsApp: as mensagens chegam uma a uma ---------------- */
  $$('[data-vitrine]').forEach((vitrine) => {
    const msgs = $$('[data-wa-msg]', vitrine);
    const digitando = $('[data-wa-digitando]', vitrine);
    const palco = $('[data-palco]', vitrine);
    const cel = $('[data-cel]', vitrine);
    if (!palco || !msgs.length) return;
    if (reduz || !('IntersectionObserver' in window)) { vitrine.classList.add('vivo'); return; }
    vitrine.classList.add('anima');
    let rodando = false, relogio = null, k = 0;
    function passo() {
      if (!rodando) return;
      if (k < msgs.length) {
        digitando && digitando.classList.add('ativo');
        relogio = setTimeout(() => {
          digitando && digitando.classList.remove('ativo');
          msgs[k].classList.add('chegou');
          k += 1;
          relogio = setTimeout(passo, k === msgs.length ? 6500 : 1300);
        }, 1000);
      } else {
        msgs.forEach((m) => m.classList.add('sai'));
        relogio = setTimeout(() => { msgs.forEach((m) => m.classList.remove('chegou', 'sai')); k = 0; passo(); }, 520);
      }
    }
    new IntersectionObserver((es) => {
      const ve = es.some((e) => e.isIntersecting);
      if (ve) {
        vitrine.classList.add('vivo');
        if (!rodando) { rodando = true; relogio = setTimeout(passo, 600); }
      } else if (rodando) { rodando = false; clearTimeout(relogio); }
    }, { threshold: 0.3 }).observe(palco);
    // o aparelho acompanha o mouse, de leve
    if (cel && matchMedia('(hover: hover) and (pointer: fine)').matches) {
      vitrine.addEventListener('pointermove', (e) => {
        const r = palco.getBoundingClientRect();
        cel.style.setProperty('--px', `${(((e.clientX - r.left) / r.width) - 0.5) * 16}deg`);
        cel.style.setProperty('--py', `${-(((e.clientY - r.top) / r.height) - 0.5) * 10}deg`);
      });
      vitrine.addEventListener('pointerleave', () => { cel.style.setProperty('--px', '0deg'); cel.style.setProperty('--py', '0deg'); });
    }
  });

  /* ================= Manifesto (02/12/2026): o texto acende na altura da leitura, o índice do método se preenche,
     a linha desce de 1991 até a próxima geração e o ano troca ao lado. A rolagem é sempre do leitor. ================= */

  // blocos que se montam uma vez, quando entram na tela (ficha, pares, casos, mesa, fecho)
  const vistas = $$('[data-mf-vista]');
  if (vistas.length) {
    if (reduz || !('IntersectionObserver' in window)) vistas.forEach((v) => v.classList.add('vista'));
    else {
      const io = new IntersectionObserver((es) => es.forEach((e) => {
        if (e.isIntersecting) { e.target.classList.add('vista'); io.unobserve(e.target); }
      }), { rootMargin: '0px 0px -16% 0px', threshold: 0.12 });
      vistas.forEach((v) => io.observe(v));
    }
  }

  // o texto: cada palavra acende quando a linha de leitura (74% da tela) passa por ela, da esquerda para a direita
  const ler = $('[data-mf-ler]');
  if (ler && !reduz) {
    const pals = [];
    const parte = (no) => [...no.childNodes].forEach((c) => {
      if (c.nodeType === 3) {
        const frag = document.createDocumentFragment();
        c.textContent.split(/(\s+)/).forEach((t) => {
          if (!t) return;
          if (/^\s+$/.test(t)) { frag.appendChild(document.createTextNode(t)); return; }
          const s = document.createElement('span');
          s.className = 'u-mf-pal'; s.textContent = t;
          frag.appendChild(s); pals.push(s);
        });
        c.replaceWith(frag);
      } else if (c.nodeType === 1) parte(c);
    });
    parte(ler);
    ler.closest('.u-mf-texto').classList.add('vivo');
    let marcas = [], pedidoL = false;
    const mede = () => {
      const base = ler.getBoundingClientRect(), w = base.width || 1;
      marcas = pals.map((s) => { const r = s.getBoundingClientRect(); return r.top + scrollY + ((r.left - base.left) / w) * r.height * 0.9; });
    };
    const acende = () => {
      pedidoL = false;
      const linha = scrollY + innerHeight * 0.74;
      for (let i = 0; i < pals.length; i++) pals[i].classList.toggle('lida', marcas[i] < linha);
    };
    mede(); acende();
    (window.unitecFontes || Promise.resolve()).then(() => { mede(); acende(); });
    addEventListener('resize', () => { mede(); acende(); });
    addEventListener('scroll', () => { if (!pedidoL) { pedidoL = true; requestAnimationFrame(acende); } }, { passive: true });
  }

  // o método: o índice marca o tempo que está sendo lido e preenche a barra de cada um
  const metodo = $('[data-mf-metodo]');
  if (metodo) {
    const caps = $$('[data-mf-cap]', metodo);
    const itens = $$('[data-mf-indice] li', metodo);
    let pedidoM = false;
    const marca = () => {
      pedidoM = false;
      const linha = innerHeight * 0.45;
      let ativo = 0;
      caps.forEach((c, k) => {
        const r = c.getBoundingClientRect();
        if (r.top < linha) ativo = k;
        const p = Math.min(1, Math.max(0, (linha - r.top) / Math.max(1, r.height)));
        if (itens[k]) itens[k].style.setProperty('--p', p.toFixed(3));
      });
      itens.forEach((li, k) => {
        li.classList.toggle('ativo', k === ativo);
        li.classList.toggle('feito', k < ativo);
        const a = $('a', li);
        if (k === ativo) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
      });
    };
    marca();
    addEventListener('scroll', () => { if (!pedidoM) { pedidoM = true; requestAnimationFrame(marca); } }, { passive: true });
    addEventListener('resize', marca);
  }

  // a linha: o fio passa por cada marco fazendo curva de nível; até 2026 é cheio, depois é tracejado (o horizonte).
  // O vermelho desce com a leitura, o marco alcançado acende e o ano grande troca, dígito por dígito.
  const linhaMf = $('[data-mf-linha]');
  if (linhaMf) {
    const trilho = $('[data-mf-trilho]', linhaMf);
    const svg = $('svg', trilho);
    const [base, futuro, luz] = $$('path', svg);
    const marcos = $$('[data-mf-marco]', linhaMf);
    const ano = $('[data-mf-ano]', linhaMf);
    const fitas = ano ? $$('.u-mf-ano__fita', ano) : [];
    const iAgora = Math.max(0, marcos.findIndex((mk) => mk.dataset.ano === '2026'));
    let nosY = [], amostras = [], total = 0, pedidoT = false, anoAtual = '';
    linhaMf.classList.add('vivo');
    const mostraAno = (a) => {
      if (!ano || a === anoAtual) return;
      anoAtual = a;
      if (/^\d{4}$/.test(a)) { ano.classList.remove('palavra'); fitas.forEach((f, i) => f.style.setProperty('--d', a[i])); }
      else ano.classList.add('palavra');
    };
    const monta = () => {
      const r = trilho.getBoundingClientRect();
      const W = svg.clientWidth || 48, H = r.height, x = 22;
      svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
      nosY = marcos.map((mk) => { const b = $('.u-mf-marco__no', mk).getBoundingClientRect(); return b.top + b.height / 2 - r.top; });
      const seg = [];
      let y0 = 0;
      nosY.forEach((y, i) => {
        const h = y - y0, lado = i % 2 ? 1 : -1;
        seg.push(`C${x + 15 * lado} ${(y0 + h * 0.35).toFixed(1)}, ${x + 15 * lado} ${(y - h * 0.35).toFixed(1)}, ${x} ${y.toFixed(1)}`);
        y0 = y;
      });
      const cauda = `L${x} ${H.toFixed(1)}`;
      base.setAttribute('d', `M${x} 0 ${seg.slice(0, iAgora + 1).join(' ')}`);
      futuro.setAttribute('d', `M${x} ${nosY[iAgora].toFixed(1)} ${seg.slice(iAgora + 1).join(' ')} ${cauda}`);
      luz.setAttribute('d', `M${x} 0 ${seg.join(' ')} ${cauda}`);
      total = luz.getTotalLength();
      // tabela comprimento x altura, para achar quanto do fio fica acima da linha de leitura
      amostras = [];
      for (let i = 0; i <= 240; i++) { const l = (total * i) / 240; amostras.push([l, luz.getPointAtLength(l).y]); }
      if (reduz) { luz.style.strokeDasharray = 'none'; }
      else { luz.style.strokeDasharray = `${total}`; }
    };
    const desenha = () => {
      pedidoT = false;
      const r = trilho.getBoundingClientRect();
      const yLeitura = innerHeight * 0.55 - r.top;
      if (!reduz && total) {
        let l = 0;
        for (const [ll, yy] of amostras) { if (yy <= yLeitura) l = ll; else break; }
        luz.style.strokeDashoffset = `${total - l}`;
      }
      let k = -1;
      nosY.forEach((y, i) => { if (y <= yLeitura) k = i; });
      marcos.forEach((mk, i) => { mk.classList.toggle('ativo', i === k); mk.classList.toggle('passou', i < k); });
      mostraAno(marcos[Math.max(0, k)].dataset.ano);
    };
    monta(); desenha();
    (window.unitecFontes || Promise.resolve()).then(() => { monta(); desenha(); });
    addEventListener('load', () => { monta(); desenha(); });
    addEventListener('resize', () => { monta(); desenha(); });
    addEventListener('scroll', () => { if (!pedidoT) { pedidoT = true; requestAnimationFrame(desenha); } }, { passive: true });
  }

  /* ---------------- Depoimentos (02/12/2026): as duas gerações da mesma família, um slide por vez ----------------
     O trilho é rolagem lateral nativa (o dedo passa no celular). Enquanto a seção está na tela, a barra da aba ativa
     marca o tempo e, quando termina, passa para o próximo. O mouse em cima ou o foco pausam; qualquer toque nos
     controles para de vez. Com "reduzir movimento", nada passa sozinho. */
  const depo = $('[data-depo]');
  if (depo) {
    const trilho = $('[data-depo-trilho]', depo);
    const slides = $$('[data-depo-slide]', depo);
    const abas = $$('[data-depo-aba]', depo);
    let atual = -1, auto = !reduz, visivelD = false, dentroD = false, indo = -1, relogioD = null;
    depo.classList.add('vivo');
    if (auto) depo.classList.add('auto', 'pausado');
    const pausa = () => depo.classList.toggle('pausado', !visivelD || dentroD);
    const marca = (i) => {
      if (i === atual) return;
      atual = i;
      slides.forEach((s, k) => {
        s.classList.toggle('ativo', k === i);
        s.setAttribute('aria-hidden', k === i ? 'false' : 'true');
        $$('button', s).forEach((b) => (k === i ? b.removeAttribute('tabindex') : b.setAttribute('tabindex', '-1')));
      });
      // tira e devolve a classe para a barra do tempo recomeçar do zero
      abas.forEach((a) => a.classList.remove('ativa'));
      void depo.offsetWidth;
      abas.forEach((a, k) => { a.classList.toggle('ativa', k === i); a.setAttribute('aria-current', k === i ? 'true' : 'false'); });
      // no celular as abas rolam de lado: a ativa vem para o meio, sem mexer na rolagem da página
      const caixa = abas[i].closest('ol');
      if (caixa && caixa.scrollWidth > caixa.clientWidth + 2) {
        const li = abas[i].parentElement;
        caixa.scrollTo({ left: li.offsetLeft - (caixa.clientWidth - li.offsetWidth) / 2, behavior: reduz ? 'auto' : 'smooth' });
      }
    };
    const vai = (i) => {
      const k = (i + slides.length) % slides.length;
      indo = k;
      clearTimeout(relogioD);
      relogioD = setTimeout(() => { indo = -1; }, 900);
      trilho.scrollTo({ left: slides[k].offsetLeft, behavior: reduz ? 'auto' : 'smooth' });
      marca(k);
    };
    const para = () => { if (!auto) return; auto = false; depo.classList.remove('auto'); };
    abas.forEach((a, k) => a.addEventListener('click', () => { para(); vai(k); }));
    $('[data-depo-ant]', depo).addEventListener('click', () => { para(); vai(atual - 1); });
    $('[data-depo-prox]', depo).addEventListener('click', () => { para(); vai(atual + 1); });
    trilho.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowRight') { e.preventDefault(); para(); vai(atual + 1); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); para(); vai(atual - 1); }
    });
    ['pointerdown', 'wheel', 'touchstart'].forEach((ev) => trilho.addEventListener(ev, para, { passive: true }));
    // quem decide o slide atual é a posição do trilho (o dedo ou a seta); durante uma ida programada, espera chegar
    let pedidoDp = false;
    trilho.addEventListener('scroll', () => {
      if (pedidoDp) return;
      pedidoDp = true;
      requestAnimationFrame(() => {
        pedidoDp = false;
        const k = Math.max(0, Math.min(slides.length - 1, Math.round(trilho.scrollLeft / Math.max(1, trilho.clientWidth))));
        if (indo >= 0) { if (k === indo) indo = -1; return; }
        marca(k);
      });
    }, { passive: true });
    // a barra da aba ativa chegou ao fim: o próximo
    abas.forEach((a, k) => $('i', a).addEventListener('animationend', () => { if (auto && k === atual) vai(atual + 1); }));
    depo.addEventListener('mouseenter', () => { dentroD = true; pausa(); });
    depo.addEventListener('mouseleave', () => { dentroD = false; pausa(); });
    depo.addEventListener('focusin', () => { dentroD = true; pausa(); });
    depo.addEventListener('focusout', (e) => { if (!depo.contains(e.relatedTarget)) { dentroD = false; pausa(); } });
    if ('IntersectionObserver' in window) new IntersectionObserver((es) => { visivelD = es.some((e) => e.isIntersecting); pausa(); }, { threshold: 0.4 }).observe(trilho);
    // o vídeo de exemplo: mostra onde o depoimento em vídeo entra
    $$('[data-depo-play]', depo).forEach((b) => b.addEventListener('click', () => { para(); b.closest('[data-depo-video]').classList.toggle('aviso'); }));
    marca(0);
  }

  /* ---------------- three.js sob demanda ---------------- */
  const conexao = navigator.connection || {};
  const temWebGL = (() => { try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch (e) { return false; } })();
  if (reduz || !temWebGL) return;
  const modulo = (nome) => import(new URL(`3d/${nome}.js`, aqui).href);

  const abertura = $('[data-abertura]');
  const dadosAbertura = $('#dados-abertura');
  if (abertura && dadosAbertura && !conexao.saveData && !/(^|-)2g$/.test(conexao.effectiveType || '')) {
    const iniciar = () => modulo('abertura').then((m) => {
      const ui = $('[data-cena]', abertura);
      const rotulo = $('[data-cena-rotulo]', abertura);
      const pontos = $$('[data-cena-ir]', abertura);
      const pausa = $('[data-cena-pausa]', abertura);
      const slides = JSON.parse(dadosAbertura.textContent);
      const ctl = m.iniciar(abertura, slides, {
        estreito: estreito(),
        aoTrocar(i) {
          pontos.forEach((p, k) => (k === i ? p.setAttribute('aria-current', 'true') : p.removeAttribute('aria-current')));
          if (!rotulo) return;
          rotulo.classList.add('troca');
          setTimeout(() => { rotulo.textContent = slides[i].rotulo; rotulo.classList.remove('troca'); }, 380);
        },
        aoComecar() { ui && (ui.hidden = false); },
      });
      if (!ctl) return;
      pontos.forEach((p, k) => p.addEventListener('click', () => ctl.irPara(k)));
      pausa && pausa.addEventListener('click', () => {
        const parado = ctl.alternar();
        pausa.setAttribute('aria-pressed', String(parado));
        $('use', pausa).setAttribute('href', parado ? '#i-play' : '#i-pausa');
        $('[data-cena-pausa-rotulo]', pausa).textContent = parado ? 'Continuar as fotos' : 'Pausar as fotos';
      });
    }).catch(() => {});
    if (document.readyState === 'complete') setTimeout(iniciar, 120); else addEventListener('load', () => setTimeout(iniciar, 120));
  }

  const telaCrede = $('[data-crede-tela]');
  if (crede && telaCrede) {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      modulo('relevo').then((m) => { relevoCtl = m.iniciar(crede, telaCrede); }).catch(() => {});
    }, { rootMargin: '600px 0px' });
    io.observe(crede);
  }

  // o mesmo relevo em outras aberturas (O que fazemos), parado no meio da leitura
  $$('[data-relevo]').forEach((secao) => {
    const tela = $('[data-relevo-tela]', secao);
    if (!tela) return;
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      modulo('relevo').then((m) => {
        const c = m.iniciar(secao, tela);
        if (!c) return;
        if (!secao.hasAttribute('data-relevo-rolagem')) { c.progresso(0.45); return; }
        // no manifesto, a curva vermelha do relevo sobe enquanto a abertura sai da tela
        let pedidoR = false;
        const sobe = () => { pedidoR = false; const r = secao.getBoundingClientRect(); c.progresso(0.32 + 0.58 * Math.min(1, Math.max(0, -r.top / Math.max(1, r.height)))); };
        sobe();
        addEventListener('scroll', () => { if (!pedidoR) { pedidoR = true; requestAnimationFrame(sobe); } }, { passive: true });
      }).catch(() => {});
    }, { rootMargin: '200px 0px' });
    io.observe(secao);
  });

  const mapa = $('[data-mapa]');
  const dadosMapa = $('#dados-mapa');
  if (mapa && dadosMapa && 'IntersectionObserver' in window) {
    const io = new IntersectionObserver((es) => {
      if (!es.some((e) => e.isIntersecting)) return;
      io.disconnect();
      modulo('territorio').then((m) => m.iniciar(mapa, JSON.parse(dadosMapa.textContent))).catch(() => {});
    }, { rootMargin: '500px 0px' });
    io.observe(mapa);
  }
})();
