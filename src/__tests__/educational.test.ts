import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import {
  initModoEducativo,
  setModoEducativo,
  renderizarAtivacoes,
} from '../js/educational.ts';

beforeEach(() => {
  document.body.innerHTML = `
    <button id="btn-modo-educativo"></button>
    <div id="painel-educativo" class="hidden">
      <button id="btn-fechar-educativo"></button>
      <p id="educativo-descricao"></p>
      <div id="ativacao-camadas"></div>
    </div>
  `;
  initModoEducativo();
  setModoEducativo(true);
});

afterEach(() => {
  setModoEducativo(false);
  document.body.innerHTML = '';
});

describe('Modo Educativo com GraphModel (MobileNet TF.js)', () => {
  it('renderiza mapas de características reais mesmo quando o GraphModel não possui propriedade layers', () => {
    const img = new Image();
    Object.defineProperty(img, 'naturalWidth', { value: 64 });
    Object.defineProperty(img, 'naturalHeight', { value: 64 });

    // MobileNet em @tensorflow-models/mobilenet encapsula um tf.GraphModel (sem .layers)
    const graphModelMobileNet = {
      model: {
        inputs: [{ name: 'images', shape: [-1, 224, 224, 3] }],
        outputs: [{ name: 'module_apply_default/MobilenetV1/Logits/SpatialSqueeze' }],
      },
    };

    renderizarAtivacoes(img, graphModelMobileNet);

    const container = document.getElementById('ativacao-camadas') as HTMLElement;
    expect(container.querySelector('.educativo-erro')).toBeNull();
    expect(container.querySelectorAll('.ativacao-camada')).toHaveLength(3);
    expect(container.querySelectorAll('.ativacao-mapa')).toHaveLength(24);
  });
});
