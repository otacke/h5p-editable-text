import Util from '@services/util';
import H5PUtil from '@services/utils-h5p.js';
import { sanitizeHTML } from '@services/sanitize.js';
import { getAccessibleContrastColor, roundColorString } from '@services/utils-color.js';
import './text-input.scss';

/** @constant {number} MINOR_VERSION_INDEX Minor version index. */
const MINOR_VERSION_INDEX = 2;

/** @constant {string[]} TEXT_TAGS Tags that semantics.json allows for the text. */
const TEXT_TAGS = H5PUtil.findSemanticsField('text').tags;

/** @constant {string[]} REMOVED_CKE_PLUGINS Plugins for content that would be removed by sanitizing. */
const REMOVED_CKE_PLUGINS = [
  'MathType', 'BlockQuote', 'CodeBlock', 'MediaEmbed', 'AutoMediaEmbed',
  'Image', 'ImageCaption', 'ImageStyle', 'ImageToolbar', 'ImageUpload',
  'Table', 'TableCaption', 'TableCellProperties', 'TableColumnResize', 'TableProperties', 'TableToolbar',
];

/** @constant {object} DEFAULT_CKE_CONFIG Config mirroring defautlt html widget in semantics.json. */
const DEFAULT_CKE_CONFIG = {
  removePlugins: REMOVED_CKE_PLUGINS,
  updateSourceElementOnDestroy: true,
  startupFocus: false,
  link: {
    defaultProtocol: 'https://',
  },
  heading: {
    options: [
      { model: 'formatted', view: 'pre', title: 'Formatted', class: 'ck-heading_formatted' },
      { model: 'paragraph', title: 'Paragraph', class: 'ck-heading_paragraph' },
    ],
  },
  fontSize: {
    options: [
      { title: 'Default', model: '1em' },
      { title: '50%', model: '0.5em' },
      { title: '56.25%', model: '0.5625em' },
      { title: '62.5%', model: '0.625em' },
      { title: '68.75%', model: '0.6875em' },
      { title: '75%', model: '0.75em' },
      { title: '87.5%', model: '0.875em' },
      { title: '100%', model: '1em' },
      { title: '112.5%', model: '1.125em' },
      { title: '125%', model: '1.25em' },
      { title: '137.5%', model: '1.375em' },
      { title: '150%', model: '1.5em' },
      { title: '162.5%', model: '1.625em' },
      { title: '175%', model: '1.75em' },
      { title: '225%', model: '2.25em' },
      { title: '300%', model: '3em' },
      { title: '450%', model: '4.5em' },
    ],
  },
  alignment: {
    options: ['left', 'center', 'right'],
  },
};

/** @constant {Array} DEFAULT_CKE_CONFIG_TOOLBAR_FULL Full toolbar configuration. */
const DEFAULT_CKE_CONFIG_TOOLBAR_FULL = [
  'bold', 'italic', 'underline', 'strikeThrough', 'Subscript', 'Superscript', '|',
  'RemoveFormat', '|',
  'alignment', 'bulletedList', 'numberedList', '|',
  'link', '|',
  'horizontalLine', 'heading', 'fontSize', 'fontColor',
];

/** @constant {Array} DEFAULT_CKE_CONFIG_TOOLBAR_REDUCED Reduced toolbar configuration. */
const DEFAULT_CKE_CONFIG_TOOLBAR_REDUCED = [
  'bold', 'italic', 'underline', 'strikeThrough', 'Subscript', 'Superscript', '|',
  'RemoveFormat', '|',
  'alignment', 'bulletedList', 'numberedList', '|',
  'link',
];

export default class TextInput {
  /**
   * @class
   * @param {object} [params] Parameters.
   * @param {object} [callbacks] Callbacks.
   */
  constructor(params = {}, callbacks = {}) {
    this.params = Util.extend({
      userCanEdit: true,
      language: 'en',
      title: 'Text',
    }, params);

    this.callbacks = Util.extend({
      onResized: () => {},
      onChanged: () => {},
    }, callbacks);

    this.params.text = sanitizeHTML(this.params.text, TEXT_TAGS);
    this.text = this.params.text;

    this.canBeHidden = true;
    this.config = DEFAULT_CKE_CONFIG;

    if (this.params.isRoot) {
      this.config.toolbar = DEFAULT_CKE_CONFIG_TOOLBAR_FULL;
    }
    else {
      this.config.toolbar = DEFAULT_CKE_CONFIG_TOOLBAR_REDUCED;
    }

    this.dom = document.createElement('div');
    this.dom.classList.add('h5p-editable-text-container');

    this.setBackgroundColor(this.params.backgroundColor);

    this.textarea = document.createElement('div');
    this.textarea.classList.add('h5p-editable-text-textarea');
    this.textarea.setAttribute('tabindex', 0);
    this.textarea.setAttribute('placeholder', this.params.placeholder);
    if (this.text) {
      this.textarea.innerHTML = this.text;
    }

    if (this.params.userCanEdit) {
      this.textarea.addEventListener('focus', (event) => {
        // Prevent outside click listener from firing when click caused focus
        this.canBeHidden = false;
        window.requestAnimationFrame(() => {
          this.canBeHidden = true;
        });

        this.initCKEditor( { text: this.textarea.innerHTML } );
        this.showCKEditor();
      });

      this.textarea.addEventListener('click', (event) => {
        this.initCKEditor( { text: this.textarea.innerHTML } );
        this.showCKEditor();
      });

      if (this.params.ckeditorIsOpenPermanently) {
        this.initCKEditor({ text: this.textarea.innerHTML, startupFocus: false });
        this.showCKEditor();
        this.textarea.classList.add('opacity-zero');
      }
      else {
        document.addEventListener('click', (event) => {
          if (!this.canBeHidden) {
            return;
          }

          const wasClickedOutside = event.target.closest('.h5p-editable-text') === null;
          if (!wasClickedOutside) {
            return;
          }

          this.hideCKEditor();
        });
      }
    }

    this.textarea.id = this.params.id;

    this.dom.append(this.textarea);
  }

  getDOM() {
    return this.dom;
  }

  /**
   * Initialize CKEditor.
   * @param {object} [config] Configuration.
   */
  initCKEditor(config = {}) {
    if (this.ckeditor) {
      return;
    }

    /*
     * Workaround for H5PCLI that for some reason adds the patch version to the path
     * @see https://h5ptechnology.atlassian.net/browse/HFP-4240
     */
    for (let uberName in H5PIntegration.libraryDirectories) {
      const path = H5PIntegration.libraryDirectories[uberName];
      let [ main, version ] = path.split('-');
      version = version.split('.').slice(0, MINOR_VERSION_INDEX).join('.');
      H5PIntegration.libraryDirectories[uberName] = `${main}-${version}`;
    }

    /*
     * Workaround for Lumi
     */
    if (H5PIntegration.urlLibraries === 'undefined/h5p/libraries') {
      H5PIntegration.urlLibraries = '/h5p/libraries';
    }


    this.ckeditor = this.buildCKEditor(config);
    this.updateTextAreaFromCKEditor();
  }

  showCKEditor() {
    if (this.isShowingCKEditor) {
      return;
    }

    const config = Util.extend(
      this.config,
      { title: this.params.a11y.textInputTitle, text: this.textarea.innerHTML },
    );

    if (!this.ckeditor) {
      this.initCKEditor(config);
    }

    // Workaround, or else CKEditor will not be initialized properly on concecutive uses
    if (window.ClassicEditor) {
      window.ClassicEditor
        .create(this.textarea, config)
        .then((editor) => {
          editor.ui.element.classList.add('h5p-ckeditor');
          editor.ui.element.style.height = '100%';
          editor.ui.element.style.width = '100%';

          // Readjust toolbar's grouped item dropdown panel,
          // since it can overflow the parent iframe element by using default positioning
          const dropdownPanel = editor.ui.view.toolbar._behavior.groupedItemsDropdown;
          dropdownPanel.panelPosition = 'auto';

          // Disable sticky toolbar, since it has problem within iframes
          editor.ui.view.stickyPanel.unbind('isActive');
          editor.ui.view.stickyPanel.isActive = false;

          editor.editing.view.focus();

          this.ckeditor = editor;
          this.ckeditor.setData(config.text ?? this.text ?? '');
        })
        .catch((error) => {
          throw new Error(`Error loading CKEditor of target ${error}`);
        });
    }
    else {
      this.ckeditor.create();
    }

    this.isShowingCKEditor = true;

    this.callOnceCKEditorVisible(this.dom, () => {
      this.textarea.classList.remove('opacity-zero');

      const ckeditorContentDOM = this.dom.querySelector('.h5p-ckeditor .ck-content');
      ckeditorContentDOM?.addEventListener('keydown', () => {
        window.requestAnimationFrame(() => {
          this.updateTextAreaFromCKEditor();
        });
        this.callbacks.onResized();
      });

      ckeditorContentDOM.addEventListener('focus', () => {
        // Prevent outside click listener from firing when focus was just given
        this.canBeHidden = false;
        window.requestAnimationFrame(() => {
          this.canBeHidden = true;
        });
      });

      const toolbar = this.dom.querySelector('.h5p-ckeditor .ck-toolbar');
      toolbar?.addEventListener('click', () => {
        this.updateTextAreaFromCKEditor();
        this.callbacks.onResized();
      });

      this.callbacks.onResized();
    });
  }

  hideCKEditor() {
    if (!this.ckeditor) {
      return;
    }

    this.updateTextAreaFromCKEditor();

    this.ckeditor.destroy();
    delete this.ckeditor;
    this.isShowingCKEditor = false;
  }

  /**
   * Build H5P.CKEditor instance (!== CKEditor instance).
   * @param {object} [config] Configuration.
   * @returns {H5P.CKEditor} H5P.CKEditor instance.
   */
  buildCKEditor(config = {}) {
    const editor = new H5P.CKEditor(
      this.params.id,
      this.params.language,
      H5P.jQuery(this.dom),
      config.text ?? this.text ?? '',
      Util.extend(this.config, config),
    );

    return editor;
  }

  /**
   * Get HTML.
   * @returns {string} HTML.
   */
  getHTML() {
    return this.ckeditor?.getData() ?? this.textarea.innerHTML ?? '';
  }

  /**
   * Set HTML.
   * @param {string} html HTML to set.
   */
  setHTML(html) {
    if (typeof html !== 'string') {
      return;
    }

    html = sanitizeHTML(html, TEXT_TAGS);

    this.text = html;
    this.textarea.innerHTML = html;

    // Quirky way to update CKEditor content as well
    if (this.ckeditor) {
      this.hideCKEditor();
      this.initCKEditor({ text: html });

      if (this.isShowingCKEditor) {
        this.showCKEditor();
      }
    }
  }

  /**
   * Set placeholder text.
   * @param {string} placeholder Placeholder text.
   */
  setPlaceholder(placeholder) {
    if (typeof placeholder !== 'string') {
      return;
    }

    this.params.placeholder = placeholder;
    this.textarea.setAttribute('placeholder', placeholder);
  }

  /**
   * Set background color.
   * @param {string} color Background color.
   */
  setBackgroundColor(color) {
    if (typeof color !== 'string' || !color) {
      return;
    }

    this.params.backgroundColor = color;
    this.dom.style.setProperty('--h5p-editable-text-background-color', color);
    const contrastColor = getAccessibleContrastColor(roundColorString(color));
    this.dom.style.setProperty('--h5p-editable-text-placeholder-color', contrastColor);
  }

  /**
   * Get background color.
   * @returns {string} Background color.
   */
  getBackgroundColor() {
    return this.params.backgroundColor;
  }

  /**
   * Get plain text.
   * @returns {string} Plain text.
   */
  getText() {
    return Util.stripHTML(this.getHTML()) ?? this.textarea.innerText ?? '';
  }

  /**
   * Reset.
   */
  reset() {
    this.wasEdited = false;
    this.text = this.params.text;
    this.hideCKEditor();

    if (this.text) {
      this.textarea.innerHTML = this.text;
    }
  }

  /**
   * Call callback function once CKEditor is visible.
   * @param {HTMLElement} dom DOM element to wait on.
   * @param {function} callback Function to call once CKEditor is visible.
   */
  callOnceCKEditorVisible(dom, callback) {
    if (typeof dom !== 'object' || typeof callback !== 'function') {
      return; // Invalid arguments
    }

    const observer = new MutationObserver(() => {
      const ckeditorDOM = dom.querySelector('.h5p-ckeditor');

      if (!ckeditorDOM) {
        return;
      }

      observer.disconnect();

      callback();
    });

    observer.observe(dom, { attributes: true, childList: true, subtree: true });
  }

  /**
   * Update textarea with content from CKEditor.
   */
  updateTextAreaFromCKEditor() {
    const editorContent = this.getHTML();

    if (this.textarea.innerHTML === editorContent) {
      return; // No change
    }

    if (!this.wasEdited) {
      this.wasEdited = true;
      this.callbacks.onEdited();
    }

    if (window.ClassicEditor) {
      window.requestAnimationFrame(() => {
        this.textarea.innerHTML = editorContent;
      });
    }
    else {
      this.textarea.innerHTML = editorContent;
    }

    this.callbacks.onChanged(editorContent);
  }
}
