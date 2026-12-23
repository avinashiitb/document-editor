module.exports = {
  webpack: {
    configure: (webpackConfig) => {
      webpackConfig.resolve = webpackConfig.resolve || {};
      webpackConfig.resolve.alias = webpackConfig.resolve.alias || {};

      // Fix Excalidraw's ESM imports for roughjs when using Webpack 5
      webpackConfig.resolve.alias['roughjs/bin/generator'] =
        'roughjs/bin/generator.js';
      webpackConfig.resolve.alias['roughjs/bin/rough'] =
        'roughjs/bin/rough.js';
      webpackConfig.resolve.alias['roughjs/bin/math'] =
        'roughjs/bin/math.js';

      return webpackConfig;
    },
  },
  jest: {
    configure: (jestConfig) => {
      // Allow Jest/Babel to transform ESM-only BlockNote 0.57+ and Tiptap/ProseMirror dependencies
      jestConfig.transformIgnorePatterns = [
        'node_modules/(?!(@blocknote|@tiptap|prosemirror-|katex|frimousse|@handlewithcare|orderedmap|rope-sequence|w3c-keyname|lib0|y-prosemirror|yjs)/)',
      ];
      return jestConfig;
    },
  },
};
