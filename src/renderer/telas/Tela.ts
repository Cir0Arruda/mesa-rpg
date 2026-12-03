/** Contrato de toda tela: desenhar-se dentro da área central. */
export abstract class Tela {
  abstract readonly titulo: string;
  abstract desenhar(area: HTMLElement): Promise<void> | void;
}
