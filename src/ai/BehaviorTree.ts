/**
 * Behavior tree mínima (memorial §12, skill `rts-behavior-trees`).
 * `running` preserva o cursor da sequência: um nó que reiniciasse do zero a cada
 * tick nunca concluiria uma tarefa de vários passos.
 */
export type Status = 'success' | 'failure' | 'running';

export interface Node<Context> {
  tick(context: Context): Status;
}

/** Folha com efeito; recebe o contexto tipado e nunca deve lançar. */
export class Action<Context> implements Node<Context> {
  constructor(
    readonly name: string,
    private readonly run: (context: Context) => Status,
  ) {}

  tick(context: Context): Status {
    return this.run(context);
  }
}

/** Folha de guarda: sucesso quando a condição é verdadeira. */
export class Condition<Context> implements Node<Context> {
  constructor(
    readonly name: string,
    private readonly predicate: (context: Context) => boolean,
  ) {}

  tick(context: Context): Status {
    return this.predicate(context) ? 'success' : 'failure';
  }
}

export class Inverter<Context> implements Node<Context> {
  constructor(private readonly child: Node<Context>) {}

  tick(context: Context): Status {
    const status = this.child.tick(context);
    if (status === 'running') return 'running';
    return status === 'success' ? 'failure' : 'success';
  }
}

/** OR: primeiro filho que não falha; `running` mantém o cursor no filho. */
export class Selector<Context> implements Node<Context> {
  private cursor = 0;

  constructor(private readonly children: readonly Node<Context>[]) {}

  tick(context: Context): Status {
    while (this.cursor < this.children.length) {
      const status = this.children[this.cursor].tick(context);
      if (status === 'running') return 'running';
      if (status === 'success') {
        this.cursor = 0;
        return 'success';
      }
      this.cursor += 1;
    }
    this.cursor = 0;
    return 'failure';
  }

  reset(): void {
    this.cursor = 0;
  }
}

/** AND: primeiro filho que falha; `running` mantém o cursor no filho. */
export class Sequence<Context> implements Node<Context> {
  private cursor = 0;

  constructor(private readonly children: readonly Node<Context>[]) {}

  tick(context: Context): Status {
    while (this.cursor < this.children.length) {
      const status = this.children[this.cursor].tick(context);
      if (status === 'failure') {
        this.cursor = 0;
        return 'failure';
      }
      if (status === 'running') return 'running';
      this.cursor += 1;
    }
    this.cursor = 0;
    return 'success';
  }

  reset(): void {
    this.cursor = 0;
  }
}
