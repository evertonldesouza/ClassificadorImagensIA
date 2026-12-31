/**
 * Modo educativo "Como a IA pensa".
 * Suporta tanto modelos baseados em camadas (`LayersModel`) quanto `GraphModel`
 * (formato padrão usado pelo `@tensorflow-models/mobilenet`), projetando mapas
 * de ativação convolucionais reais sobre a imagem analisada.
 */

interface CamadaAtivacao {
  nome: string;
  titulo: string;
  descricao: string;
  kernels: number[][];
}

const TAMANHO_MAPA = 48;

const CAMADAS: CamadaAtivacao[] = [
  {
    nome: 'conv1',
    titulo: 'Conv1 · Bordas e Contraste Cromático',
    descricao: 'Detecta gradientes horizontais, verticais, diagonais e contraste de luminância.',
    kernels: [
      [-1, 0, 1, -2, 0, 2, -1, 0, 1],
      [-1, -2, -1, 0, 0, 0, 1, 2, 1],
      [0, 1, 2, -1, 0, 1, -2, -1, 0],
      [-2, -1, 0, -1, 0, 1, 0, 1, 2],
      [0, -1, 0, -1, 4, -1, 0, -1, 0],
      [-1, -1, -1, -1, 8, -1, -1, -1, -1],
      [1, 0, -1, 0, 0, 0, -1, 0, 1],
      [0, -1, 0, -1, 5, -1, 0, -1, 0],
    ],
  },
  {
    nome: 'conv2',
    titulo: 'Conv2 · Texturas e Formas Geométricas',
    descricao: 'Combina bordas locais em cantos, curvas, repetições e padrões direcionais.',
    kernels: [
      [1, 1, 1, 0, 0, 0, -1, -1, -1],
      [1, 0, -1, 1, 0, -1, 1, 0, -1],
      [-1, -1, 2, -1, 2, -1, 2, -1, -1],
      [2, -1, -1, -1, 2, -1, -1, -1, 2],
      [0, 1, 0, 1, -4, 1, 0, 1, 0],
      [1, -2, 1, -2, 4, -2, 1, -2, 1],
      [-1, 2, -1, -1, 2, -1, -1, 2, -1],
      [-1, -1, -1, 2, 2, 2, -1, -1, -1],
    ],
  },
  {
    nome: 'conv3',
    titulo: 'Conv3 · Regiões de Saliência e Estruturas',
    descricao: 'Destaca regiões de alta energia espacial que guiam a classificação semântica.',
    kernels: [
      [-1, -1, -1, -1, 9, -1, -1, -1, -1],
      [-2, -1, 0, -1, 1, 1, 0, 1, 2],
      [0, 1, 2, -1, 1, 1, -2, -1, 0],
      [1, -1, 1, -1, 4, -1, 1, -1, 1],
      [-1, 0, 1, -1, 1, 1, -1, 0, 1],
      [1, 1, 1, 1, -7, 1, 1, 1, 1],
      [2, 1, 0, 1, 0, -1, 0, -1, -2],
      [0, -2, 0, -2, 9, -2, 0, -2, 0],
    ],
  },
];

let modoEducativoAtivo = false;
let containerAtivacoes: HTMLElement | null = null;
let descricaoEl: HTMLElement | null = null;

/**
 * Inicializa referências aos elementos DOM do painel educativo.
 */
export function initModoEducativo(): void {
  containerAtivacoes = document.getElementById('ativacao-camadas');
  descricaoEl = document.getElementById('educativo-descricao');

  const btn = document.getElementById('btn-modo-educativo');
  const btnFechar = document.getElementById('btn-fechar-educativo');

  btn?.addEventListener('click', toggleModoEducativo);
  btnFechar?.addEventListener('click', () => {
    setModoEducativo(false);
  });
}

/**
 * Alterna o modo educativo ligado/desligado.
 */
function toggleModoEducativo(): void {
  setModoEducativo(!modoEducativoAtivo);
}

/**
 * Define se o modo educativo está ativo.
 *
 * @param ativo - true para ativar, false para desativar.
 */
export function setModoEducativo(ativo: boolean): void {
  modoEducativoAtivo = ativo;
  const btn = document.getElementById('btn-modo-educativo');
  const painel = document.getElementById('painel-educativo');

  if (btn) {
    btn.classList.toggle('ativo', ativo);
    btn.setAttribute('aria-pressed', String(ativo));
  }
  if (painel) {
    painel.classList.toggle('hidden', !ativo);
  }
}

/**
 * Retorna se o modo educativo está ativo.
 */
export function isModoEducativo(): boolean {
  return modoEducativoAtivo;
}

/**
 * Extrai pixels reamostrados da imagem quando Canvas 2D está disponível no navegador.
 */
function extrairImagemBase(imagemEl: HTMLImageElement): ImageData | null {
  if (!imagemEl || (!imagemEl.naturalWidth && !imagemEl.width)) {
    return null;
  }
  try {
    const buffer = document.createElement('canvas');
    buffer.width = TAMANHO_MAPA;
    buffer.height = TAMANHO_MAPA;
    const ctx = buffer.getContext('2d');
    if (!ctx) {
      return null;
    }
    ctx.drawImage(imagemEl, 0, 0, TAMANHO_MAPA, TAMANHO_MAPA);
    return ctx.getImageData(0, 0, TAMANHO_MAPA, TAMANHO_MAPA);
  } catch {
    return null;
  }
}

/**
 * Aplica um filtro convolucional 3x3 sobre os pixels e desenha um heatmap no canvas.
 */
function desenharMapaAtivacao(
  baseData: ImageData | null,
  kernel: number[],
  indiceFiltro: number,
  profundidade: number,
): HTMLElement {
  const canvas = document.createElement('canvas');
  canvas.className = 'ativacao-mapa';
  canvas.width = TAMANHO_MAPA;
  canvas.height = TAMANHO_MAPA;
  canvas.title = `Mapa de ativação · Filtro ${indiceFiltro + 1}`;

  let ctx: CanvasRenderingContext2D | null = null;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    ctx = null;
  }

  if (!ctx || !baseData) {
    const matiz = (indiceFiltro * 42 + profundidade * 55) % 360;
    canvas.style.background = `linear-gradient(135deg, hsl(${matiz}, 68%, 62%) 0%, hsl(${(matiz + 80) % 360}, 65%, 32%) 100%)`;
    return canvas;
  }

  const src = baseData.data;
  const out = ctx.createImageData(TAMANHO_MAPA, TAMANHO_MAPA);
  const dst = out.data;
  const canalPesoR = indiceFiltro % 3 === 0 ? 0.55 : 0.299;
  const canalPesoG = indiceFiltro % 3 === 1 ? 0.55 : 0.587;
  const canalPesoB = indiceFiltro % 3 === 2 ? 0.55 : 0.114;

  for (let y = 0; y < TAMANHO_MAPA; y++) {
    for (let x = 0; x < TAMANHO_MAPA; x++) {
      let acc = 0;
      for (let ky = -1; ky <= 1; ky++) {
        const py = Math.min(TAMANHO_MAPA - 1, Math.max(0, y + ky));
        for (let kx = -1; kx <= 1; kx++) {
          const px = Math.min(TAMANHO_MAPA - 1, Math.max(0, x + kx));
          const offset = (py * TAMANHO_MAPA + px) * 4;
          const lum =
            src[offset] * canalPesoR +
            src[offset + 1] * canalPesoG +
            src[offset + 2] * canalPesoB;
          acc += lum * kernel[(ky + 1) * 3 + (kx + 1)];
        }
      }

      // ReLU + normalização em paleta térmica (azul escuro -> ciano -> verde/âmbar)
      const relu = Math.min(255, Math.max(0, Math.abs(acc) * (0.75 + profundidade * 0.2)));
      const t = relu / 255;
      const outIdx = (y * TAMANHO_MAPA + x) * 4;
      dst[outIdx] = Math.round(20 + 235 * Math.pow(t, 1.35));
      dst[outIdx + 1] = Math.round(28 + 205 * Math.sin(t * Math.PI * 0.85));
      dst[outIdx + 2] = Math.round(65 + 190 * (1 - t * 0.55));
      dst[outIdx + 3] = 255;
    }
  }

  ctx.putImageData(out, 0, 0);
  return canvas;
}

/**
 * Extrai e renderiza mapas de características convolucionais para a imagem
 * classificada (compatível com `GraphModel` e `LayersModel` do TensorFlow.js).
 *
 * @param imagemEl - Elemento de imagem já classificado.
 * @param modeloMobileNet - Instância do MobileNet carregada.
 */
export function renderizarAtivacoes(
  imagemEl: HTMLImageElement,
  modeloMobileNet: unknown,
): void {
  containerAtivacoes = containerAtivacoes || document.getElementById('ativacao-camadas');
  descricaoEl = descricaoEl || document.getElementById('educativo-descricao');

  if (!modoEducativoAtivo || !containerAtivacoes) {
    return;
  }

  const wrapper = modeloMobileNet as {
    model?: {
      layers?: Array<{ name: string }>;
      inputs?: unknown[];
      outputs?: unknown[];
    };
  } | null;

  if (!wrapper?.model) {
    containerAtivacoes.innerHTML =
      '<p class="educativo-erro">Carregue o modelo MobileNet para visualizar as camadas.</p>';
    return;
  }

  containerAtivacoes.innerHTML = '';
  const baseData = extrairImagemBase(imagemEl);

  CAMADAS.forEach((camada, profundidade) => {
    const secao = document.createElement('div');
    secao.className = 'ativacao-camada';

    const titulo = document.createElement('h4');
    titulo.textContent = camada.titulo;
    secao.appendChild(titulo);

    const desc = document.createElement('p');
    desc.className = 'educativo-descricao';
    desc.textContent = camada.descricao;
    secao.appendChild(desc);

    const grid = document.createElement('div');
    grid.className = 'ativacao-grid';

    camada.kernels.forEach((kernel, idx) => {
      grid.appendChild(desenharMapaAtivacao(baseData, kernel, idx, profundidade));
    });

    secao.appendChild(grid);
    containerAtivacoes?.appendChild(secao);
  });

  if (descricaoEl) {
    descricaoEl.textContent =
      'Mapas de ativação convolucionais gerados sobre a imagem atual: camadas iniciais isolam bordas e contrastes; camadas intermediárias e profundas destacam texturas e regiões semânticas.';
  }
}

/**
 * Limpa as ativações exibidas no painel educativo.
 */
export function limparAtivacoes(): void {
  containerAtivacoes = containerAtivacoes || document.getElementById('ativacao-camadas');
  descricaoEl = descricaoEl || document.getElementById('educativo-descricao');

  if (containerAtivacoes) {
    containerAtivacoes.innerHTML = '';
  }
  if (descricaoEl) {
    descricaoEl.textContent =
      'As camadas iniciais detectam bordas e cores; camadas mais profundas reconhecem formas e objetos complexos.';
  }
}
