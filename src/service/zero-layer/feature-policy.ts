import { ZeroLayerError_ACU } from './model';

/** 零层功能总开关；关闭时存档只保留，不参与普通功能的运行路由。 */
export function isZeroLayerFeatureEnabled_ACU(): boolean {
  return true;
}

export function assertZeroLayerFeatureEnabled_ACU(): void {
  if (!isZeroLayerFeatureEnabled_ACU()) {
    throw new ZeroLayerError_ACU('mode-disabled', 'Tính năng Tầng 0 đã tắt, không thể bật lại hoặc thực hiện thao tác Tầng 0.');
  }
}
