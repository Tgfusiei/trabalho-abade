const API_KEY = '5fe08bb7bde44a3689876c213ca8dff3';

const ramInput = document.getElementById('ram');
const vramInput = document.getElementById('vram');
const cpuInput = document.getElementById('cpu');
const btnSearch = document.getElementById('btn-search');
const gameSearchInput = document.getElementById('game-search');
const resultContainer = document.getElementById('result-container');
const errorMessage = document.getElementById('error-message');

const compatibleSection = document.getElementById('compatible-section');
const compatibleList = document.getElementById('compatible-list');
const loadingGames = document.getElementById('loading-games');

let catalogoJogos = [];

// Carrega jogos populares de PC em segundo plano para filtrar automaticamente
async function carregarCatalogoInicial() {
  try {
    const res = await fetch(`https://api.rawg.io/api/games?key=${API_KEY}&platforms=4&page_size=25`);
    const data = await res.json();
    if (!data.results) return;

    const detalhesPromises = data.results.map(g =>
      fetch(`https://api.rawg.io/api/games/${g.id}?key=${API_KEY}`).then(r => r.json())
    );

    const detalhesJogos = await Promise.all(detalhesPromises);

    catalogoJogos = detalhesJogos.map(jogo => {
      const pcPlatform = jogo.platforms?.find(p => p.platform.id === 4);
      const reqText = pcPlatform?.requirements?.minimum || "";
      const parsed = extrairRequisitos(reqText);
      return {
        name: jogo.name,
        image: jogo.background_image || '',
        reqText,
        ...parsed
      };
    }).filter(j => j.reqText.length > 0);

    loadingGames.classList.add('hidden');
    atualizarListaEmTempoReal();
  } catch (err) {
    console.error("Erro ao carregar catálogo:", err);
  }
}

// Dispara a atualização em tempo real sempre que digitar RAM, VRAM ou CPU
[ramInput, vramInput, cpuInput].forEach(input => {
  input.addEventListener('input', atualizarListaEmTempoReal);
});

function atualizarListaEmTempoReal() {
  const userRam = parseFloat(ramInput.value) || 0;
  const userVramMb = parseFloat(vramInput.value) || 0;
  const userCpuText = cpuInput.value.trim();

  // Só mostra a lista se o usuário começar a preencher algo
  if (userRam === 0 && userVramMb === 0 && !userCpuText) {
    compatibleSection.classList.add('hidden');
    return;
  }

  compatibleSection.classList.remove('hidden');

  if (catalogoJogos.length === 0) return;

  const userVramGb = userVramMb / 1024;
  const userCpuScore = calcularScoreCpu(userCpuText);

  const jogosQueRodam = catalogoJogos.filter(jogo => {
    const temRam = userRam >= jogo.requiredRamGb;
    const temVram = userVramGb >= jogo.requiredVramGb;
    const temCpu = userCpuScore >= jogo.requiredCpuScore;
    return temRam && temVram && temCpu;
  });

  compatibleList.innerHTML = '';

  if (jogosQueRodam.length === 0) {
    compatibleList.innerHTML = '<span class="hint-text">Nenhum jogo do catálogo inicial roda com essas configurações ainda.</span>';
    return;
  }

  jogosQueRodam.forEach(jogo => {
    const card = document.createElement('div');
    card.className = 'mini-game-card';
    const vramLabel = jogo.requiredVramGb < 1
      ? `${Math.round(jogo.requiredVramGb * 1024)}MB`
      : `${jogo.requiredVramGb}GB`;

    card.innerHTML = `
      <img src="${jogo.image}" alt="${jogo.name}">
      <div class="mini-game-info">
        <span class="mini-game-title">${jogo.name}</span>
        <span class="mini-game-reqs">Mín: ${Math.ceil(jogo.requiredRamGb)}GB RAM | ${vramLabel} VRAM</span>
      </div>
    `;

    // Ao clicar no jogo sugerido, preenche a busca e exibe os detalhes completos dele
    card.addEventListener('click', () => {
      gameSearchInput.value = jogo.name;
      verificarJogo();
    });

    compatibleList.appendChild(card);
  });
}

btnSearch.addEventListener('click', verificarJogo);
gameSearchInput.addEventListener('keypress', (e) => {
  if (e.key === 'Enter') verificarJogo();
});

gameSearchInput.addEventListener('input', () => {
  errorMessage.classList.add('hidden');
});

function calcularScoreCpu(textoCpu) {
  const texto = textoCpu.toLowerCase().trim();
  if (!texto) return 50;

  const matchModerno = texto.match(/(i[3579]|ryzen\s*[3579])[\s-]*(\d{4,5})?/i);
  
  if (matchModerno) {
    const familia = matchModerno[1].toLowerCase().replace(/\s+/g, '');
    const modeloNum = matchModerno[2] || '';

    const baseScores = {
      'i3': 100, 'ryzen3': 100,
      'i5': 200, 'ryzen5': 200,
      'i7': 300, 'ryzen7': 300,
      'i9': 400, 'ryzen9': 400
    };

    let score = baseScores[familia] || 150;

    if (modeloNum.length === 5) {
      const geracao = parseInt(modeloNum.substring(0, 2));
      score += geracao * 15;
    } else if (modeloNum.length === 4) {
      const geracao = parseInt(modeloNum.substring(0, 1));
      score += geracao * 15;
    } else {
      score += 4 * 15;
    }

    return score;
  }

  if (texto.includes('fx-8') || texto.includes('fx 8')) return 140;
  if (texto.includes('fx-6') || texto.includes('fx 6')) return 120;
  if (texto.includes('core 2 quad') || texto.includes('phenom')) return 70;
  if (texto.includes('core 2 duo') || texto.includes('dual core') || texto.includes('pentium') || texto.includes('athlon')) return 50;

  return 100;
}

function extrairRequisitos(reqText) {
  // RAM
  const matchRam = reqText.match(/(?:RAM|memory|system)[^\n\r\d]*?(\d+(?:\.\d+)?)\s*(GB|MB|KB)/i) || 
                    reqText.match(/(\d+(?:\.\d+)?)\s*(GB|MB|KB)\s*(?:RAM|memory)/i) ||
                    reqText.match(/(\d+(?:\.\d+)?)\s*GB/i);
  let requiredRamGb = 4;
  if (matchRam) {
    const valor = parseFloat(matchRam[1]);
    const unidade = (matchRam[2] || 'GB').toUpperCase();
    if (unidade === 'GB') requiredRamGb = valor;
    else if (unidade === 'MB') requiredRamGb = valor / 1024;
    else if (unidade === 'KB') requiredRamGb = valor / (1024 * 1024);
  }

  // VRAM
  const matchVram = reqText.match(/(?:graphics|video|vga|gpu|vram|card)[^\n\r\d]*?(\d+(?:\.\d+)?)\s*(GB|MB|KB)/i) ||
                    reqText.match(/(\d+(?:\.\d+)?)\s*(GB|MB|KB)[^\n\r]*?(?:vga|gpu|vram|video|graphics)/i);
  let requiredVramGb = 0;
  if (matchVram) {
    const valor = parseFloat(matchVram[1]);
    const unidade = matchVram[2].toUpperCase();
    if (unidade === 'GB') requiredVramGb = valor;
    else if (unidade === 'MB') requiredVramGb = valor / 1024;
    else if (unidade === 'KB') requiredVramGb = valor / (1024 * 1024);
  }

  // CPU
  const matchCpuReq = reqText.match(/(?:processor|cpu)[^\n\r]*?((?:i[3579]|ryzen\s*[3579])[\s-]*\d{4,5}|i[3579]|ryzen\s*[3579]|fx[\s-]*\d{4}|core\s*2\s*(?:duo|quad)|phenom)/i) ||
                      reqText.match(/((?:i[3579]|ryzen\s*[3579])[\s-]*\d{4,5}|i[3579]|ryzen\s*[3579]|fx[\s-]*\d{4}|core\s*2\s*(?:duo|quad)|phenom)/i);
  const requiredCpuText = matchCpuReq ? matchCpuReq[1] : '';
  const requiredCpuScore = requiredCpuText ? calcularScoreCpu(requiredCpuText) : 50;

  return { requiredRamGb, requiredVramGb, requiredCpuText, requiredCpuScore };
}

async function verificarJogo() {
  const nomeJogo = gameSearchInput.value.trim();
  const userRam = parseFloat(ramInput.value) || 0;
  const userVramMb = parseFloat(vramInput.value) || 0;
  const userVram = userVramMb / 1024;
  const userCpuText = cpuInput.value;

  if (!nomeJogo) {
    errorMessage.classList.remove('hidden');
    return;
  }

  errorMessage.classList.add('hidden');

  try {
    const response = await fetch(`https://api.rawg.io/api/games?key=${API_KEY}&search=${encodeURIComponent(nomeJogo)}`);
    const data = await response.json();

    if (!data.results || data.results.length === 0) return;

    const jogo = data.results[0];
    const reqResponse = await fetch(`https://api.rawg.io/api/games/${jogo.id}?key=${API_KEY}`);
    const jogoDetalhes = await reqResponse.json();

    const pcPlatform = jogoDetalhes.platforms?.find(p => p.platform.id === 4);
    const reqText = pcPlatform?.requirements?.minimum || "Requisitos não informados.";

    const { requiredRamGb, requiredVramGb, requiredCpuText, requiredCpuScore } = extrairRequisitos(reqText);
    const userCpuScore = calcularScoreCpu(userCpuText);

    const temRam = userRam >= requiredRamGb;
    const temVram = userVram >= requiredVramGb;
    const temCpu = userCpuScore >= requiredCpuScore;

    const roda = temRam && temVram && temCpu;

    document.getElementById('game-title').innerText = jogo.name;
    document.getElementById('game-image').src = jogo.background_image || '';
    document.getElementById('game-requirements').innerText = reqText;

    const badge = document.getElementById('status-badge');
    if (roda) {
      badge.innerText = "🟢 RODA NO SEU PC";
      badge.className = "badge success";
    } else {
      let motivo = [];
      if (!temRam) motivo.push(`${Math.ceil(requiredRamGb)}GB RAM`);
      if (!temVram) {
        const vramExigidaTexto = requiredVramGb < 1 ? Math.round(requiredVramGb * 1024) + 'MB' : requiredVramGb + 'GB';
        motivo.push(`${vramExigidaTexto} VRAM`);
      }
      if (!temCpu && requiredCpuText) motivo.push(`CPU ${requiredCpuText.toUpperCase()}`);

      badge.innerText = `🔴 NÃO RODA (Exige: ${motivo.join(' / ')})`;
      badge.className = "badge danger";
    }

    resultContainer.classList.remove('hidden');

  } catch (error) {
    console.error("Erro na requisição:", error);
  }
}

// Inicia o carregamento automático do catálogo ao abrir a página
carregarCatalogoInicial();
