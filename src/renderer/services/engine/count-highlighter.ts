import { RenderData, RenderedCount } from '../../../chart-parser/types';
import { lowerBound } from '../../helpers';
import { COUNT_ACTIVE_CLASS, COUNT_PAST_CLASS } from './constants';

export class CountHighlighter {
  private counts: RenderedCount[] = [];
  private activeIdx = -1;

  setMusic(renderData: RenderData[]): void {
    this.reset();
    this.counts = renderData.flatMap(({ counts }) => counts ?? []);
  }

  follow(tick: number): void {
    const target =
      lowerBound(
        this.counts.length,
        (index) => this.counts[index].tick > tick,
      ) - 1;

    if (target === this.activeIdx) {
      return;
    }

    this.counts[this.activeIdx]?.element.classList.remove(COUNT_ACTIVE_CLASS);

    for (let i = Math.max(this.activeIdx, 0); i < target; i += 1) {
      this.counts[i].element.classList.add(COUNT_PAST_CLASS);
    }

    for (let i = Math.max(target, 0); i < this.activeIdx; i += 1) {
      this.counts[i].element.classList.remove(COUNT_PAST_CLASS);
    }

    this.counts[target]?.element.classList.add(COUNT_ACTIVE_CLASS);
    this.activeIdx = target;
  }

  reset(): void {
    this.follow(-Infinity);
  }
}
