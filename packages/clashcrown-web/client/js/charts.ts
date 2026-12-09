import * as Chartist from 'chartist';
import { ILineChartOptions, IResponsiveOptionTuple } from 'chartist';
// tslint:disable-next-line:no-import-side-effect
import 'chartist-plugin-tooltips';

/**
 * Progression Charts
 */
export class Charts {
  constructor() {
    $('.chart').each((i: number, el: HTMLElement) => {
      const labels: string[] = el.dataset.labels.split(',');
      const data: number[] = el.dataset.data.split(',').map(Number);
      this.generate(el, labels, data);
    });
  }

  // tslint:disable-next-line:max-func-body-length
  public generate(el: HTMLElement, labels: string[], data: number[]): void {
    const isBig: boolean = el.classList.contains('chart-big');
    const options: Chartist.ILineChartOptions = {
      showArea: true,
      showPoint: false,
      fullWidth: true,
      lineSmooth: Chartist.Interpolation.simple(),
      axisY: {
        showGrid: false
      }
    };

    if (isBig) {
        options.plugins = [Chartist.plugins.tooltip()];
        options.showPoint = true;
        // options.axisY.onlyInteger = true;
    } else {
        options.axisX = {
            showGrid: false
        };
        options.axisY.offset = 0;
    }

    const responsiveOptions: IResponsiveOptionTuple<ILineChartOptions>[] = [
      ['screen and (max-width: 991px)', {
        showPoint: false,
        axisX: {
          labelInterpolationFnc: (label: string, index: number, labels): string => {
            if (index === 0) {
              return label;
            } else if (index === labels.length - 1) {
              return label;
            }

            const divisor: number = labels.length > 8 ? 4 : 2;
            if (index + divisor >= labels.length) { return ''; }

            return index % divisor === 0 ? label : '';
          }
        }
      }],
      ['screen and (max-width: 350px)', {
        axisX: {
          labelInterpolationFnc: (label, index, labels): string => {
            if (index === 0) {
              return label;
            } else if (index === labels.length - 1) {
              return label;
            }

            return '';
          },
          showGrid: false
        }
      }],
      ['screen and (min-width: 992px)', {
        axisY: {
          labelInterpolationFnc: (label, index, labels): string => {
            if (index === 0) {
              return label;
            } else if (index === labels.length - 1) {
              return label;
            }

            const isEven: boolean = labels.length % 2 === 0;
            const n: 2 | 3 = isEven ? 3 : 2;

            return index % n === 0 ? label : '';
          }
        },
        axisX: {
          labelInterpolationFnc: (label: string, index: number, labels: string[]): string => {
            if (index === 0) {
              return label;
            } else if (index === labels.length - 1) {
              return label;
            }

            const divisor: number = labels.length > 8 ? 2 : 1;
            if (index + divisor >= labels.length) { return ''; }

            return index % divisor === 0 ? label : '';
          }
        }
      }]
    ];

    const chart: Chartist.IChartistLineChart = new Chartist.Line(
      el,
      {
        labels,
        series: [data]
      },
      options,
      responsiveOptions
    );

    chart.on('created', () => {
      if (!isBig) {
        return;
      }

      let latestVerticalLabel: HTMLElement = null;
      const verticalLabels: NodeListOf<Element> = el.querySelectorAll('.ct-labels .ct-vertical');
      [].forEach.call(verticalLabels, (label: HTMLElement) => {
        const labelNumber: number = parseInt(label.innerText, 10);
        if (!isNaN(labelNumber)) {
          label.innerText = this.label(labelNumber, 1);
        }
        latestVerticalLabel = label;
      });

      if (el.dataset.icon !== 'undefined') {
        const tooltip: IChartistToolTipSelector = <IChartistToolTipSelector>el.querySelector('.chartist-tooltip');
        tooltip.style.backgroundImage = `url(${el.dataset.icon})`;
        tooltip.style.paddingLeft = '55px';

        if (latestVerticalLabel) {
          // tslint:disable-next-line:no-inner-html
          latestVerticalLabel.innerHTML = `<img src="${el.dataset.icon}">`;
        }
      }
    });
  }

  private label(number, decimals): string {
    let x: number = (`${number}`).length;
    const d: number = 10 ** decimals;
    x -= x % 3;

    return Math.round(number * d / (10 ** x)) / d + ' kMGTPE'[x / 3];
  }
}

interface IChartistToolTipSelector extends Element {
  style: {
    backgroundImage: string;
    paddingLeft: string;
  }
}
