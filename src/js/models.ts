/**
 * Gerenciamento de modelos de IA (MobileNet e COCO-SSD).
 * Controla carregamento resiliente via Google Cloud Storage (sem redirects frágeis
 * do tfhub.dev/kaggle), fallback de modelo e de backend (WebGL -> CPU),
 * deduplicação de requisições concorrentes e recuperação limpa após falhas.
 */

import * as tf from '@tensorflow/tfjs';
import * as mobilenet from '@tensorflow-models/mobilenet';
import * as cocoSsd from '@tensorflow-models/coco-ssd';
import { els, atualizarProgresso, setModelStatus } from './ui.ts';

export type NomeModelo = 'mobilenet' | 'coco-ssd';
export type InstanciaModelo = mobilenet.MobileNet | cocoSsd.ObjectDetection;

/** Endpoints estáticos oficiais do TensorFlow.js (CORS *, sem URLs assinadas expirando). */
export const MOBILENET_PRIMARY_URL =
  'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v1_1.0_224/model.json';
export const MOBILENET_FALLBACK_URL =
  'https://storage.googleapis.com/tfjs-models/savedmodel/mobilenet_v2_1.0_224/model.json';
export const COCO_SSD_MODEL_URL =
  'https://storage.googleapis.com/tfjs-models/savedmodel/ssdlite_mobilenet_v2/model.json';

/** Instâncias em cache dos modelos (evita recarregamento). */
let mobilenetModel: mobilenet.MobileNet | null = null;
let cocoModel: cocoSsd.ObjectDetection | null = null;

/** Promises em voo para deduplicar chamadas concorrentes ao mesmo modelo. */
const carregamentosEmVoo: Partial<Record<NomeModelo, Promise<InstanciaModelo>>> = {};

/** Modelo atualmente ativo e seu nome. */
let modelo: InstanciaModelo | null = null;
let modeloName: NomeModelo = 'mobilenet';

/**
 * Inicializa o backend do TensorFlow.js, caindo para CPU caso WebGL falhe.
 */
async function garantirBackendPronto(forcarCpu = false): Promise<void> {
  try {
    if (forcarCpu && tf.getBackend() !== 'cpu') {
      await tf.setBackend('cpu');
    }
    await tf.ready();
  } catch {
    if (tf.getBackend() !== 'cpu') {
      await tf.setBackend('cpu');
      await tf.ready();
    }
  }
}

/**
 * Executa o download e aquecimento do MobileNet com fallback automático
 * entre MobileNet v1 (GCS) -> MobileNet v2 (GCS) -> fallback CPU se necessário.
 */
async function carregarInstanciaMobileNet(): Promise<mobilenet.MobileNet> {
  await garantirBackendPronto(false);
  try {
    return await mobilenet.load({
      version: 1,
      alpha: 1,
      modelUrl: MOBILENET_PRIMARY_URL,
      inputRange: [0, 1],
    });
  } catch (erroPrimario) {
    console.warn('[IA] Falha na URL primária do MobileNet; tentando fallback v2:', erroPrimario);
    atualizarProgresso(55, 'Tentando servidor alternativo MobileNet...');
    try {
      return await mobilenet.load({
        version: 2,
        alpha: 1,
        modelUrl: MOBILENET_FALLBACK_URL,
        inputRange: [0, 1],
      });
    } catch (erroFallback) {
      if (tf.getBackend() !== 'cpu') {
        console.warn('[IA] Tentando fallback do MobileNet em backend CPU:', erroFallback);
        await garantirBackendPronto(true);
        return await mobilenet.load({
          version: 1,
          alpha: 1,
          modelUrl: MOBILENET_PRIMARY_URL,
          inputRange: [0, 1],
        });
      }
      throw erroFallback;
    }
  }
}

/**
 * Executa o download e aquecimento do COCO-SSD com fallback para backend CPU.
 */
async function carregarInstanciaCocoSsd(): Promise<cocoSsd.ObjectDetection> {
  await garantirBackendPronto(false);
  try {
    return await cocoSsd.load({
      base: 'lite_mobilenet_v2',
      modelUrl: COCO_SSD_MODEL_URL,
    });
  } catch (erroPrimario) {
    if (tf.getBackend() !== 'cpu') {
      console.warn('[IA] Falha no COCO-SSD com WebGL; tentando backend CPU:', erroPrimario);
      atualizarProgresso(60, 'Inicializando COCO-SSD em modo compatibilidade...');
      await garantirBackendPronto(true);
      return await cocoSsd.load({
        base: 'lite_mobilenet_v2',
        modelUrl: COCO_SSD_MODEL_URL,
      });
    }
    throw erroPrimario;
  }
}

/**
 * Carrega (ou recupera do cache de memória) o modelo solicitado.
 * Deduplica chamadas concorrentes e preserva o estado anterior em caso de falha.
 *
 * @param name - Nome do modelo a carregar.
 * @returns Instância do modelo carregado.
 */
export async function carregarModelo(name: NomeModelo): Promise<InstanciaModelo> {
  els.modeloProgresso?.classList.remove('hidden');
  setModelStatus('loading', `Carregando ${name === 'coco-ssd' ? 'COCO-SSD' : 'MobileNet'}...`);

  if (name === 'mobilenet' && mobilenetModel) {
    modelo = mobilenetModel;
    modeloName = 'mobilenet';
    finalizarCarregamento('MobileNet pronto para análise');
    return modelo;
  }
  if (name === 'coco-ssd' && cocoModel) {
    modelo = cocoModel;
    modeloName = 'coco-ssd';
    finalizarCarregamento('COCO-SSD pronto para detecção');
    return modelo;
  }

  const emVoo = carregamentosEmVoo[name];
  if (emVoo) {
    const instancia = await emVoo;
    modelo = instancia;
    modeloName = name;
    finalizarCarregamento('Modelo carregado com sucesso!');
    return instancia;
  }

  const modeloAnterior = modelo;
  const nomeAnterior = modeloName;

  const tarefa = (async (): Promise<InstanciaModelo> => {
    atualizarProgresso(15, 'Inicializando motor TensorFlow.js...');
    if (name === 'mobilenet') {
      atualizarProgresso(35, 'Baixando pesos MobileNet...');
      mobilenetModel = await carregarInstanciaMobileNet();
      return mobilenetModel;
    }

    atualizarProgresso(35, 'Baixando pesos COCO-SSD...');
    cocoModel = await carregarInstanciaCocoSsd();
    return cocoModel;
  })();

  carregamentosEmVoo[name] = tarefa;

  try {
    const instancia = await tarefa;
    modelo = instancia;
    modeloName = name;
    atualizarProgresso(100, 'Modelo pronto!');
    finalizarCarregamento('Modelo carregado com sucesso!');
    return instancia;
  } catch (err) {
    modelo = modeloAnterior;
    modeloName = modeloAnterior ? nomeAnterior : 'mobilenet';
    els.modeloProgresso?.classList.add('hidden');
    atualizarProgresso(0, '');
    habilitarControles(modelo !== null);
    setModelStatus(
      'error',
      modeloAnterior
        ? `Falha ao carregar ${name}. Mantido ${nomeAnterior} ativo.`
        : 'Falha ao carregar modelo de IA. Verifique a conexão.',
    );
    throw err;
  } finally {
    delete carregamentosEmVoo[name];
  }
}

/**
 * Finaliza o carregamento: atualiza status, habilita controles e esconde
 * a barra de progresso após um curto atraso.
 */
function finalizarCarregamento(mensagem: string): void {
  setModelStatus('ready', mensagem);
  setTimeout(() => {
    if (!carregamentosEmVoo.mobilenet && !carregamentosEmVoo['coco-ssd']) {
      els.modeloProgresso?.classList.add('hidden');
    }
  }, 500);
  habilitarControles(true);
}

/**
 * Habilita ou desabilita os botões de entrada (câmera/upload).
 *
 * @param habilitado - Se true, habilita os controles.
 */
export function habilitarControles(habilitado: boolean): void {
  const btnWebcam = els.btnWebcam as HTMLButtonElement | null;
  const btnUpload = els.btnUpload as HTMLButtonElement | null;
  if (btnWebcam) {
    btnWebcam.disabled = !habilitado;
  }
  if (btnUpload) {
    btnUpload.disabled = !habilitado;
  }
}

/**
 * Retorna o modelo ativo.
 */
export function getModelo(): InstanciaModelo | null {
  return modelo;
}

/**
 * Retorna o nome do modelo ativo.
 */
export function getModeloName(): NomeModelo {
  return modeloName;
}
