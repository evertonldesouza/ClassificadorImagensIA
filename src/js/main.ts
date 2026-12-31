/**
 * Ponto de entrada da aplicação.
 * Conecta módulos (UI, modelo, classificador, câmera, histórico, SW),
 * configura ouvintes de evento, atalhos de teclado e inicia o carregamento
 * resiliente do modelo padrão com suporte a nova tentativa.
 */

import {
  els,
  checkInitialTheme,
  toggleTheme,
  mostrarModalConfirmacao,
  showToast,
  copiarParaClipboard,
  renderHistoricoUI,
} from './ui.ts';
import {
  carregarModelo,
  getModelo,
  getModeloName,
  type NomeModelo,
} from './models.ts';
import {
  processarImagemUrl,
  desenharResultados,
  desenharBoundingBoxes,
  comprimirImagem,
  classificarElemento,
} from './classifier.ts';
import {
  initModoEducativo,
  isModoEducativo,
  renderizarAtivacoes,
  limparAtivacoes,
} from './educational.ts';
import {
  startWebcam,
  pararCamera,
  trocarCamera,
  capturarFoto,
  iniciarAnaliseTempoReal,
  pararAnaliseTempoReal,
  isAnalisandoTempoReal,
} from './camera.ts';
import {
  limparHistorico,
  exportarHistoricoBlob,
} from './history.ts';
import {
  registrarSW,
  aplicarAtualizacaoSW,
  ouvirAtualizacaoSW,
} from './sw.ts';
import { traduzir } from './i18n.ts';

let ultimoResultado: { className: string; probability: number; bbox?: number[] }[] = [];
let ultimoModeloSolicitado: NomeModelo = 'mobilenet';

/**
 * Sincroniza visualmente e via ARIA os cards e o `<select>` do modelo selecionado.
 */
function sincronizarCardsModelo(name: NomeModelo): void {
  document.querySelectorAll('.modelo-card').forEach((c) => {
    const ativo = c.getAttribute('data-model') === name;
    c.classList.toggle('active', ativo);
    c.setAttribute('aria-pressed', String(ativo));
  });

  const sel = document.getElementById('modelo-select') as HTMLSelectElement | null;
  if (sel) {
    sel.value = name;
  }
}

/**
 * Seleciona o modelo nos cards e no select, disparando o carregamento/retry.
 *
 * @param name - Nome do modelo a selecionar.
 */
export function selectModelo(name: NomeModelo): void {
  ultimoModeloSolicitado = name;
  sincronizarCardsModelo(name);

  const sel = document.getElementById('modelo-select') as HTMLSelectElement | null;
  if (sel) {
    sel.dispatchEvent(new Event('change'));
  }
}

/**
 * Alterna o modelo ativo (ou reexecuta o carregamento caso o modelo atual tenha falhado).
 */
async function handleModeloChange(): Promise<void> {
  const sel = els.modeloSelect as HTMLSelectElement | null;
  const novo = ((sel?.value as NomeModelo | undefined) || ultimoModeloSolicitado);
  ultimoModeloSolicitado = novo;

  if (novo === getModeloName() && getModelo() !== null) {
    return;
  }

  if (getModelo() !== null) {
    showToast(`Trocando para ${novo === 'coco-ssd' ? 'COCO-SSD' : 'MobileNet'} — aguarde`, 'warning', 2000);
  }

  try {
    await carregarModelo(novo);
    sincronizarCardsModelo(getModeloName());

    // Se já há uma imagem aberta no preview, reclassifica automaticamente com o novo modelo
    const imagemPreview = els.imagemPreview as HTMLImageElement | null;
    if (
      imagemPreview &&
      !imagemPreview.classList.contains('hidden') &&
      imagemPreview.src &&
      imagemPreview.naturalWidth > 0
    ) {
      const results = await classificarElemento(imagemPreview);
      ultimoResultado = results;
      desenharResultados(results);
      if (getModeloName() === 'coco-ssd') {
        desenharBoundingBoxes(results);
      } else {
        els.bboxCanvas?.classList.add('hidden');
        if (isModoEducativo()) {
          renderizarAtivacoes(imagemPreview, getModelo());
        }
      }
    }
  } catch (err) {
    sincronizarCardsModelo(getModeloName());
    showToast(`Não foi possível carregar ${novo}: ${(err as Error).message}`, 'error');
  }
}

/**
 * Manipula a seleção de arquivos via input de upload (arrasta e solta ou clique).
 *
 * @param e - Evento de mudança do input de arquivo.
 */
async function handleFiles(e: Event): Promise<void> {
  const target = e.target as HTMLInputElement | null;
  const files = Array.from(target?.files || []);
  if (!files.length) {
    return;
  }
  els.areaUpload?.classList.add('hidden');

  for (const file of files) {
    if (!file.type.startsWith('image/')) {
      showToast(`Arquivo inválido: ${file.name}`, 'error');
      continue;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast(`${file.name} > 10 MB, ignorado`, 'warning');
      continue;
    }

    const compressed = await comprimirImagem(file);
    const imgUrl = URL.createObjectURL(compressed);
    try {
      await processarImagemUrl(imgUrl, file.name);
      const imagemPreview = els.imagemPreview as HTMLImageElement;
      ultimoResultado = await classificarElemento(imagemPreview);

      if (isModoEducativo() && getModeloName() === 'mobilenet') {
        const modelo = getModelo();
        if (modelo) {
          renderizarAtivacoes(imagemPreview, modelo);
        }
      }
    } finally {
      URL.revokeObjectURL(imgUrl);
    }
  }

  if (target) {
    target.value = '';
  }
  if (files.length > 1) {
    showToast(`${files.length} imagens analisadas`, 'success');
  }
}

/**
 * Baixa a imagem em preview (resultado da classificação).
 */
function baixarResultado(): void {
  const imagemPreview = els.imagemPreview as HTMLImageElement;
  const src = imagemPreview.src;
  if (!src) {
    return;
  }
  const link = document.createElement('a');
  link.href = src;
  link.download = 'classificacao-ia.jpg';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

/**
 * Compartilha o resultado via Web Share API (arquivo ou fallback de URL).
 */
async function compartilharResultado(): Promise<void> {
  if (!navigator.share) {
    showToast('Seu navegador não suporta compartilhamento', 'warning');
    return;
  }

  const topResult = ultimoResultado.length
    ? traduzir(ultimoResultado[0].className ?? 'minha imagem')
    : 'minha imagem';

  try {
    const imagemPreview = els.imagemPreview as HTMLImageElement;
    const response = await fetch(imagemPreview.src);
    const blob = await response.blob();
    const file = new File([blob], 'classificacao-ia.jpg', { type: blob.type });

    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({
        title: 'Resultado da Classificação',
        text: `Veja o que a IA encontrou: ${topResult}!`,
        files: [file],
      });
    } else {
      await navigator.share({
        title: 'Resultado da Classificação',
        text: `Veja o que a IA encontrou: ${topResult}!`,
        url: window.location.href,
      });
    }
  } catch (err) {
    if ((err as Error).name !== 'AbortError') {
      showToast(`Compartilhamento falhou: ${(err as Error).message}`, 'error');
    }
  }
}

/**
 * Copia o texto do resultado principal para a área de transferência.
 */
function copiarResultado(): void {
  if (!ultimoResultado.length) {
    showToast('Nenhum resultado para copiar', 'warning');
    return;
  }
  const texto = ultimoResultado
    .map(
      (r, i) =>
        `${i + 1}. ${traduzir(r.className)} — ${Math.round((r.probability ?? 0) * 100)}%`,
    )
    .join('\n');
  copiarParaClipboard(texto).then((ok) => {
    showToast(ok ? 'Resultado copiado!' : 'Não foi possível copiar', ok ? 'success' : 'error');
  });
}

/**
 * Limpa a análise atual (preview, resultado, câmera).
 */
function limparAnaliseAtual(): void {
  const imagemPreview = els.imagemPreview as HTMLImageElement | null;
  const videoPreview = els.videoPreview as HTMLVideoElement | null;
  const bboxCanvas = els.bboxCanvas as HTMLCanvasElement | null;
  imagemPreview?.classList.add('hidden');
  videoPreview?.classList.add('hidden');
  bboxCanvas?.classList.add('hidden');
  if (imagemPreview) {
    imagemPreview.removeAttribute('src');
  }
  pararCamera();
  limparAtivacoes();
  const resultado = els.resultado;
  if (resultado) {
    resultado.innerHTML = '<div class="resultado-empty">// aguardando análise</div>';
  }
  els.acoesResultado?.classList.add('hidden');
  ultimoResultado = [];
}

/**
 * Configura todos os ouvintes de evento da aplicação.
 */
function configurarOuvintes(): void {
  // Seleção de modelo (cards com suporte a mouse e teclado)
  document.querySelectorAll('.modelo-card').forEach((card) => {
    const acionarCard = () => {
      const name = card.getAttribute('data-model');
      if (name === 'mobilenet' || name === 'coco-ssd') {
        selectModelo(name);
      }
    };

    card.addEventListener('click', acionarCard);
    card.addEventListener('keydown', (ev) => {
      const keyEvent = ev as KeyboardEvent;
      if (keyEvent.key === 'Enter' || keyEvent.key === ' ') {
        keyEvent.preventDefault();
        acionarCard();
      }
    });
  });

  // Troca de modelo via <select> e botão de retry em caso de erro
  els.modeloSelect?.addEventListener('change', () => {
    void handleModeloChange();
  });

  els.btnRetryModelo?.addEventListener('click', () => {
    void handleModeloChange();
  });

  // Upload / drag & drop
  els.uploadInput?.addEventListener('change', (e) => {
    void handleFiles(e);
  });
  els.btnUpload?.addEventListener('click', () => {
    els.areaUpload?.classList.remove('hidden');
  });

  const areaUpload = els.areaUpload;
  if (areaUpload) {
    areaUpload.addEventListener('dragover', (e) => {
      e.preventDefault();
      areaUpload.classList.add('dragover');
    });
    areaUpload.addEventListener('dragleave', () => {
      areaUpload.classList.remove('dragover');
    });
    areaUpload.addEventListener('drop', (e) => {
      e.preventDefault();
      areaUpload.classList.remove('dragover');
      if (!e.dataTransfer) {
        return;
      }
      const files = Array.from(e.dataTransfer.files).filter((f) =>
        f.type.startsWith('image/'),
      );
      if (files.length) {
        void handleFiles({ target: { files } } as unknown as Event);
      }
    });
  }

  // Câmera
  els.btnWebcam?.addEventListener('click', () => {
    void startWebcam();
  });
  els.btnCapturar?.addEventListener('click', () => {
    void capturarFoto();
  });
  els.btnParar?.addEventListener('click', pararCamera);
  els.btnTrocarCamera?.addEventListener('click', () => {
    void trocarCamera();
  });

  // Ações do resultado
  els.btnLimpar?.addEventListener('click', limparAnaliseAtual);
  els.btnDownload?.addEventListener('click', baixarResultado);
  els.btnCompartilhar?.addEventListener('click', () => {
    void compartilharResultado();
  });
  document.getElementById('btn-copiar-resultado')?.addEventListener('click', copiarResultado);

  // Atualizar painel educativo imediatamente quando ativado sobre uma imagem já aberta
  document.getElementById('btn-modo-educativo')?.addEventListener('click', () => {
    const imagemPreview = els.imagemPreview as HTMLImageElement | null;
    if (
      isModoEducativo() &&
      getModeloName() === 'mobilenet' &&
      imagemPreview &&
      !imagemPreview.classList.contains('hidden')
    ) {
      renderizarAtivacoes(imagemPreview, getModelo());
    }
  });

  // Toggle classificação em tempo real da câmera
  const btnTempoReal = document.getElementById('btn-tempo-real');
  if (btnTempoReal) {
    btnTempoReal.addEventListener('click', () => {
      const ativo = !isAnalisandoTempoReal();
      if (ativo) {
        iniciarAnaliseTempoReal();
      } else {
        pararAnaliseTempoReal();
      }
      btnTempoReal.classList.toggle('ativo', ativo);
      btnTempoReal.setAttribute('aria-pressed', String(ativo));
      showToast(
        ativo ? 'Tempo real ativado' : 'Tempo real desativado',
        'success',
        1500,
      );
    });
  }

  // Limite de confiança
  const confThreshold = els.confThreshold as HTMLInputElement | null;
  if (confThreshold) {
    confThreshold.addEventListener('input', function () {
      const confThresholdValue = els.confThresholdValue;
      if (confThresholdValue) {
        confThresholdValue.textContent = `${this.value}%`;
      }
      localStorage.setItem('ia_conf_threshold', this.value);
      if (ultimoResultado.length) {
        desenharResultados(ultimoResultado);
        if (getModeloName() === 'coco-ssd') {
          desenharBoundingBoxes(ultimoResultado);
        }
      }
    });
    const savedThreshold = localStorage.getItem('ia_conf_threshold');
    if (savedThreshold !== null) {
      confThreshold.value = savedThreshold;
      const confThresholdValue = els.confThresholdValue;
      if (confThresholdValue) {
        confThresholdValue.textContent = `${savedThreshold}%`;
      }
    }
  }

  // Histórico
  els.btnLimparHistorico?.addEventListener('click', () => {
    mostrarModalConfirmacao(() => {
      limparHistorico();
      renderHistoricoUI();
      showToast('Histórico limpo');
    });
  });
  els.btnExportHistorico?.addEventListener('click', () => {
    const blob = exportarHistoricoBlob();
    if (!blob) {
      showToast('Nenhum histórico para exportar', 'warning');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'historico-classificador-ia.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    showToast('Histórico exportado com sucesso!');
  });

  // Tema
  els.themeToggle?.addEventListener('click', toggleTheme);

  // SW atualização
  els.btnSwUpdate?.addEventListener('click', aplicarAtualizacaoSW);

  // Atalhos de teclado
  document.addEventListener('keydown', (e) => {
    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.classList.contains('modelo-card'))
    ) {
      return;
    }
    if (e.key === 'Escape') {
      limparAnaliseAtual();
      pararAnaliseTempoReal();
    } else if (e.key === 'c' || e.key === 'C') {
      const btnWebcam = els.btnWebcam as HTMLButtonElement | null;
      if (btnWebcam && !btnWebcam.disabled) {
        const videoPreview = els.videoPreview as HTMLVideoElement | null;
        if (videoPreview?.srcObject) {
          pararCamera();
        } else {
          void startWebcam();
        }
      }
    } else if (e.key === 'r' || e.key === 'R') {
      void capturarFoto();
    } else if (e.key === '1') {
      selectModelo('mobilenet');
    } else if (e.key === '2') {
      selectModelo('coco-ssd');
    }
  });
}

/**
 * Inicialização da aplicação.
 */
async function init(): Promise<void> {
  checkInitialTheme();
  initModoEducativo();
  configurarOuvintes();
  renderHistoricoUI();

  // Registra ouvintes do SW antes do registro, sem disparar reload no 1º claim
  ouvirAtualizacaoSW();
  registrarSW();

  try {
    await carregarModelo('mobilenet');
  } catch (err) {
    showToast(`Erro ao carregar modelo: ${(err as Error).message}`, 'error');
  }
}

(window as unknown as { selectModelo?: typeof selectModelo }).selectModelo =
  selectModelo;

void init();
