/** @type {import('stylelint').Config} */
export default {
  extends: 'stylelint-config-standard',
  rules: {
    'at-rule-no-unknown': [
      true,
      {
        ignoreAtRules: ['tailwind', 'apply', 'layer', 'theme', 'custom-variant'],
      },
    ],
    'color-hex-length': null,
    'hue-degree-notation': null,
    'import-notation': null,
    'lightness-notation': null,
    'rule-empty-line-before': null,
    'value-keyword-case': null,
    // iOS 12 对现代空格语法和斜杠透明度支持不完整，因此保留 rgba 逗号语法。
    'color-function-notation': 'legacy',
    'color-function-alias-notation': null,
    'alpha-value-notation': 'number',
    // 继续使用 max-width 前缀范围写法，兼容旧版 Safari 的媒体查询解析。
    'media-feature-range-notation': 'prefix',
    // 旧版 Safari 需要 -webkit-text-size-adjust 与 -webkit-max-content。
    'property-no-vendor-prefix': null,
    'value-no-vendor-prefix': null,
    // top/right/bottom/left 比 inset 拥有更好的 iOS 12 兼容性。
    'declaration-block-no-redundant-longhand-properties': null,
    // 保留 :not(:disabled) 等简单选择器写法，避免强制改写选择器列表。
    'selector-not-notation': null,
  },
};
