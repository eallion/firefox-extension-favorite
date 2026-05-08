// Favorite Extension Main Script
class FavoriteExtension {
  constructor() {
    this.config = {
      apiUrl: '',
      platform: 'edgeone',
      password: '',
      showSubcategories: false
    };
    this.categories = [];
    this.subcategories = [];
    this.selectedCategory = '';
    this.selectedSubcategory = '';
    this.currentTab = null;
    this.linkType = 'current';
    this.customLink = {
      title: '',
      url: '',
      description: '',
      icon: '',
      iconType: 'faviconextractor'
    };
    this.categoriesCache = null;
    this.categoriesCacheTime = 0;
    this.CACHE_TTL = 5 * 60 * 1000; // 5 分钟缓存

    this.init();
  }

  async init() {
    try {
      await this.getCurrentTab();
      await this.loadConfig();
      this.bindEvents();
      this.updatePageInfo();

      if (this.isConfigured()) {
        this.toggleSection('save');
        await this.loadCategories();
      } else {
        this.toggleSection('config');
      }
    } catch (error) {
      console.error('Init failed:', error);
      this.showStatus('初始化失败，请刷新重试', 'error');
    }
  }

  // ========== 工具方法 ==========

  createSvgIcon(d) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '1em');
    svg.setAttribute('height', '1em');
    svg.setAttribute('viewBox', '0 0 1024 1024');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', d);
    svg.appendChild(path);
    return svg;
  }

  createSaveIcon() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('width', '1em');
    svg.setAttribute('height', '1em');
    svg.setAttribute('viewBox', '0 0 16 16');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('fill', 'currentColor');
    path.setAttribute('d', 'M10.414 1H1v14h14V5.586zM4 4h5v2H4zm8 5v4h-2v-2H6v2H4V9z');
    svg.appendChild(path);
    return svg;
  }

  createSpinner() {
    const div = document.createElement('div');
    div.className = 'spinner';
    return div;
  }

  setButtonLoading(btn, text) {
    btn.textContent = '';
    btn.appendChild(this.createSpinner());
    btn.appendChild(document.createTextNode(' ' + text));
  }

  sanitize(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/[<>]/g, '').trim().slice(0, 1000);
  }

  async fetchWithTimeout(url, options = {}, timeout = 10000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeout);
    try {
      const response = await fetch(url, { ...options, signal: controller.signal });
      clearTimeout(timer);
      return response;
    } catch (error) {
      clearTimeout(timer);
      if (error.name === 'AbortError') {
        throw new Error('请求超时，请检查网络连接');
      }
      throw error;
    }
  }

  // ========== Tab ==========

  async getCurrentTab() {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      this.currentTab = tab;
    } catch (error) {
      console.error('Failed to get current tab:', error);
    }
  }

  // ========== Config ==========

  async loadConfig() {
    return new Promise((resolve) => {
      chrome.storage.sync.get(['favoriteConfig', 'lastUsedCategory', 'lastUsedSubcategory'], (result) => {
        if (chrome.runtime.lastError) {
          console.error('Failed to load config:', chrome.runtime.lastError);
          resolve();
          return;
        }
        if (result.favoriteConfig) {
          this.config = { ...this.config, ...result.favoriteConfig };
          this.updateConfigUI();
        }
        if (result.lastUsedCategory) {
          this.selectedCategory = result.lastUsedCategory;
        }
        if (result.lastUsedSubcategory) {
          this.selectedSubcategory = result.lastUsedSubcategory;
        }
        resolve();
      });
    });
  }

  saveConfig() {
    return new Promise((resolve, reject) => {
      chrome.storage.sync.set({ favoriteConfig: this.config }, () => {
        if (chrome.runtime.lastError) {
          console.error('Failed to save config:', chrome.runtime.lastError);
          reject(chrome.runtime.lastError);
        } else {
          resolve();
        }
      });
    });
  }

  saveLastUsedCategory() {
    chrome.storage.sync.set({
      lastUsedCategory: this.selectedCategory,
      lastUsedSubcategory: this.selectedSubcategory
    });
  }

  updateConfigUI() {
    const apiUrlEl = document.getElementById('apiUrl');
    const passwordEl = document.getElementById('password');
    const showSubEl = document.getElementById('showSubcategories');

    if (apiUrlEl) apiUrlEl.value = this.config.apiUrl || '';
    if (passwordEl) passwordEl.value = this.config.password || '';
    if (showSubEl) showSubEl.checked = this.config.showSubcategories || false;

    const platformRadio = document.querySelector(`input[name="platform"][value="${this.config.platform}"]`);
    if (platformRadio) {
      platformRadio.checked = true;
    }
  }

  updatePageInfo() {
    if (this.currentTab) {
      document.getElementById('pageTitle').textContent = this.currentTab.title || '无标题';
      document.getElementById('pageUrl').textContent = this.currentTab.url || '';
    }
  }

  isConfigured() {
    return this.config.apiUrl && this.config.password;
  }

  // ========== API ==========

  getApiUrl() {
    return `https://${this.config.apiUrl}/api/storage`;
  }

  createAuthHeaders() {
    const headers = new Headers();
    headers.append('x-auth-password', this.config.password);
    headers.append('Content-Type', 'application/json');
    return headers;
  }

  async testApiConnection() {
    const apiUrl = this.getApiUrl();
    try {
      const response = await this.fetchWithTimeout(
        `${apiUrl}?getConfig=true&readOnly=true`,
        { method: 'GET', headers: this.createAuthHeaders() },
        10000
      );

      if (!response.ok) {
        if (response.status === 401) throw new Error('密码验证失败，请检查密码是否正确');
        if (response.status === 404) throw new Error('API 地址不存在，请检查地址是否正确');
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      this.categories = data.categories || [];
      this.subcategories = this.categories.filter(cat => cat.parentId);
      return true;
    } catch (error) {
      if (error.message.includes('non ISO-8859-1')) {
        throw new Error('密码包含特殊字符，请使用简单 ASCII 字符');
      }
      if (error.name === 'TypeError' && error.message.includes('fetch')) {
        throw new Error('网络连接失败，请检查地址是否正确或网络是否正常');
      }
      throw error;
    }
  }

  // ========== Events ==========

  bindEvents() {
    // 链接类型切换
    document.querySelectorAll('input[name="linkType"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (e.target.checked) {
          this.linkType = e.target.value;
          this.toggleLinkTypeSection();
        }
      });
    });

    // 自定义链接输入
    const customTitle = document.getElementById('customTitle');
    const customUrl = document.getElementById('customUrl');
    const customDescription = document.getElementById('customDescription');
    const customIcon = document.getElementById('customIcon');
    const iconTypeSelect = document.getElementById('iconType');
    const previewIconBtn = document.getElementById('previewIconBtn');

    if (customTitle) customTitle.addEventListener('input', (e) => {
      this.customLink.title = e.target.value;
      this.validateSaveForm();
    });
    if (customUrl) customUrl.addEventListener('input', (e) => {
      this.customLink.url = e.target.value;
      this.validateSaveForm();
    });
    if (customDescription) customDescription.addEventListener('input', (e) => {
      this.customLink.description = e.target.value;
    });
    if (iconTypeSelect) iconTypeSelect.addEventListener('change', (e) => {
      this.customLink.iconType = e.target.value;
      this.toggleIconInput(e.target.value);
    });
    if (customIcon) customIcon.addEventListener('input', (e) => {
      this.customLink.icon = e.target.value;
    });
    if (previewIconBtn) previewIconBtn.addEventListener('click', () => {
      this.previewIcon();
    });

    // 测试按钮
    document.getElementById('testBtn').addEventListener('click', () => {
      this.testConnection();
    });

    // 保存配置按钮
    document.getElementById('saveConfigBtn').addEventListener('click', () => {
      this.saveConfigFromForm();
    });

    // 净化网址按钮
    const cleanUrlBtn = document.getElementById('cleanUrlBtn');
    if (cleanUrlBtn) {
      cleanUrlBtn.addEventListener('click', () => {
        this.handleCleanUrl();
      });
    }

    // 二级目录选项
    const showSubcategoriesEl = document.getElementById('showSubcategories');
    if (showSubcategoriesEl) {
      showSubcategoriesEl.addEventListener('change', (e) => {
        this.config.showSubcategories = e.target.checked;
        this.saveConfig();

        const subcategoriesList = document.getElementById('subcategoriesList');
        if (subcategoriesList) {
          if (e.target.checked && this.subcategories.length > 0) {
            this.updateSubcategoriesUI();
            subcategoriesList.classList.remove('hidden');
          } else {
            subcategoriesList.classList.add('hidden');
          }
        }
      });
    }

    // 分类选择
    const categorySelect = document.getElementById('categorySelect');
    if (categorySelect) {
      categorySelect.addEventListener('change', (e) => {
        this.selectedCategory = e.target.value;
        this.selectedSubcategory = '';
        this.saveLastUsedCategory();
        if (this.config.showSubcategories) {
          this.updateSubcategoriesUI();
        }
        this.validateSaveForm();
      });
    }
  }

  // ========== Section Toggle ==========

  toggleSection(section) {
    const configSection = document.getElementById('configSection');
    const saveSection = document.getElementById('saveSection');
    const settingsBtn = document.getElementById('settingsBtn');
    const saveBtn = document.getElementById('saveBtn');

    if (section === 'config') {
      configSection.style.display = 'block';
      saveSection.style.display = 'none';
      saveBtn.style.display = 'none';
      settingsBtn.style.display = 'none';
      document.getElementById('status').textContent = '';
    } else {
      configSection.style.display = 'none';
      saveSection.style.display = 'block';

      settingsBtn.className = 'btn btn-secondary';
      settingsBtn.textContent = '';
      settingsBtn.appendChild(this.createSvgIcon('M512.5 390.6c-29.9 0-57.9 11.6-79.1 32.8c-21.1 21.2-32.8 49.2-32.8 79.1s11.7 57.9 32.8 79.1c21.2 21.1 49.2 32.8 79.1 32.8s57.9-11.7 79.1-32.8c21.1-21.2 32.8-49.2 32.8-79.1s-11.7-57.9-32.8-79.1a110.96 110.96 0 0 0-79.1-32.8m412.3 235.5l-65.4-55.9c3.1-19 4.7-38.4 4.7-57.7s-1.6-38.8-4.7-57.7l65.4-55.9a32.03 32.03 0 0 0 9.3-35.2l-.9-2.6a442.5 442.5 0 0 0-79.6-137.7l-1.8-2.1a32.12 32.12 0 0 0-35.1-9.5l-81.2 28.9c-30-24.6-63.4-44-99.6-57.5l-15.7-84.9a32.05 32.05 0 0 0-25.8-25.7l-2.7-.5c-52-9.4-106.8-9.4-158.8 0l-2.7.5a32.05 32.05 0 0 0-25.8 25.7l-15.8 85.3a353.4 353.4 0 0 0-98.9 57.3l-81.8-29.1a32 32 0 0 0-35.1 9.5l-1.8 2.1a445.9 445.9 0 0 0-79.6 137.7l-.9 2.6c-4.5 12.5-.8 26.5 9.3 35.2l66.2 56.5c-3.1 18.8-4.6 38-4.6 57c0 19.2 1.5 38.4 4.6 57l-66 56.5a32.03 32.03 0 0 0-9.3 35.2l.9 2.6c18.1 50.3 44.8 96.8 79.6 137.7l1.8 2.1a32.12 32.12 0 0 0 35.1 9.5l81.8-29.1c29.8 24.5 63 43.9 98.9 57.3l15.8 85.3a32.05 32.05 0 0 0 25.8 25.7l2.7.5a448.3 448.3 0 0 0 158.8 0l2.7-.5a32.05 32.05 0 0 0 25.8-25.7l15.7-84.9c36.2-13.6 69.6-32.9 99.6-57.5l81.2 28.9a32 32 0 0 0 35.1-9.5l1.8-2.1c34.8-41.1 61.5-87.4 79.6-137.7l.9-2.6c4.3-12.4.6-26.3-9.5-35m-412.3 52.2c-97.1 0-175.8-78.7-175.8-175.8s78.7-175.8 175.8-175.8s175.8 78.7 175.8 175.8s-78.7 175.8-175.8 175.8'));
      settingsBtn.appendChild(document.createTextNode(' 设置'));
      settingsBtn.style.display = 'flex';
      settingsBtn.onclick = () => this.toggleSection('config');

      if (this.isConfigured()) {
        saveBtn.style.display = 'flex';
        saveBtn.disabled = this.categories.length === 0;
        saveBtn.textContent = '';
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('width', '1em');
        svg.setAttribute('height', '1em');
        svg.setAttribute('viewBox', '0 0 16 16');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('fill', 'currentColor');
        path.setAttribute('d', 'M10.414 1H1v14h14V5.586zM4 4h5v2H4zm8 5v4h-2v-2H6v2H4V9z');
        svg.appendChild(path);
        saveBtn.appendChild(svg);
        saveBtn.appendChild(document.createTextNode(this.categories.length === 0 ? ' 加载中...' : ' 保存'));
        saveBtn.onclick = () => this.saveBookmark();
      } else {
        saveBtn.style.display = 'none';
      }
    }
  }

  toggleLinkTypeSection() {
    const currentSection = document.getElementById('currentPageSection');
    const customSection = document.getElementById('customLinkSection');

    if (this.linkType === 'current') {
      currentSection.style.display = 'block';
      customSection.style.display = 'none';
    } else {
      currentSection.style.display = 'none';
      customSection.style.display = 'block';
    }

    this.validateSaveForm();
  }

  validateSaveForm() {
    const saveBtn = document.getElementById('saveBtn');
    if (!saveBtn) return;

    let isValid = false;
    if (this.linkType === 'current') {
      isValid = !!(this.currentTab && this.currentTab.url);
    } else {
      isValid = !!(this.customLink.title && this.customLink.url);
    }
    isValid = isValid && !!this.selectedCategory;
    saveBtn.disabled = !isValid;
  }

  // ========== Config Actions ==========

  async testConnection() {
    const testBtn = document.getElementById('testBtn');
    const originalText = testBtn.textContent;

    const apiUrl = document.getElementById('apiUrl').value.trim();
    const password = document.getElementById('password').value.trim();
    const platform = document.querySelector('input[name="platform"]:checked')?.value || 'edgeone';

    if (!apiUrl || !password) {
      this.showStatus('请填写完整的 API 地址和密码', 'error');
      return;
    }

    testBtn.disabled = true;
    this.setButtonLoading(testBtn, '测试中...');
    this.showStatus('正在测试连接...', 'testing');

    const originalConfig = { ...this.config };
    try {
      this.config.apiUrl = apiUrl;
      this.config.password = password;
      this.config.platform = platform;

      const success = await this.testApiConnection();
      if (success) {
        this.config = { apiUrl, password, platform, showSubcategories: this.config.showSubcategories };
        this.showStatus('✅ 连接成功！分类加载中...', 'success');
        await this.loadCategories();
        setTimeout(() => {
          this.showStatus('✅ 测试成功！您可以开始保存书签了。', 'success');
        }, 1000);
      } else {
        this.config = originalConfig;
      }
    } catch (error) {
      this.config = originalConfig;
      this.showStatus(`❌ 连接失败：${error.message}`, 'error');
    } finally {
      testBtn.disabled = false;
      testBtn.textContent = originalText;
    }
  }

  async saveConfigFromForm() {
    const apiUrl = document.getElementById('apiUrl').value.trim();
    const password = document.getElementById('password').value.trim();
    const platform = document.querySelector('input[name="platform"]:checked')?.value || 'edgeone';

    if (!apiUrl || !password) {
      this.showStatus('请填写完整的 API 地址和密码', 'error');
      return;
    }

    const saveConfigBtn = document.getElementById('saveConfigBtn');
    const originalText = saveConfigBtn.textContent;
    saveConfigBtn.disabled = true;
    this.setButtonLoading(saveConfigBtn, '保存中...');
    this.showStatus('正在验证配置并获取分类...', 'testing');

    const originalConfig = { ...this.config };
    try {
      this.config.apiUrl = apiUrl;
      this.config.password = password;
      this.config.platform = platform;

      const success = await this.testApiConnection();
      if (success) {
        this.config = { apiUrl, password, platform, showSubcategories: this.config.showSubcategories };
        try {
          await this.saveConfig();
        } catch (e) {
          this.showStatus('⚠️ 配置保存失败，下次打开可能需要重新设置', 'error');
        }

        if (this.categories.length === 0) {
          await this.loadCategories();
        }

        this.showStatus('✅ 配置保存成功！', 'success');
        setTimeout(() => this.toggleSection('save'), 1500);
      } else {
        this.config = originalConfig;
        this.showStatus('❌ 配置验证失败，请检查设置', 'error');
      }
    } catch (error) {
      this.config = originalConfig;
      this.showStatus(`❌ 配置验证失败：${error.message}`, 'error');
    } finally {
      saveConfigBtn.disabled = false;
      saveConfigBtn.textContent = originalText;
    }
  }

  // ========== Categories ==========

  async loadCategories() {
    const categorySelect = document.getElementById('categorySelect');
    const loadingEl = document.getElementById('categoryLoading');
    const saveBtn = document.getElementById('saveBtn');

    if (!categorySelect || !loadingEl) return;

    // 检查缓存
    const now = Date.now();
    if (this.categoriesCache && (now - this.categoriesCacheTime) < this.CACHE_TTL) {
      this.categories = this.categoriesCache;
      this.subcategories = this.categories.filter(cat => cat.parentId);
      this.updateCategoriesUI();
      this.restoreLastUsedCategory();
      if (saveBtn) saveBtn.disabled = false;
      return;
    }

    categorySelect.style.display = 'none';
    loadingEl.style.display = 'flex';

    try {
      const apiUrl = this.getApiUrl();
      const response = await this.fetchWithTimeout(
        `${apiUrl}?getConfig=true&readOnly=true`,
        { method: 'GET', headers: this.createAuthHeaders() },
        10000
      );

      if (!response.ok) {
        if (response.status === 401) throw new Error('密码验证失败，请检查密码是否正确');
        throw new Error(`HTTP ${response.status}: ${response.statusText}`);
      }

      const data = await response.json();
      this.categories = data.categories || [];
      this.subcategories = this.categories.filter(cat => cat.parentId);

      // 更新缓存
      this.categoriesCache = this.categories;
      this.categoriesCacheTime = Date.now();

      this.updateCategoriesUI();
      this.restoreLastUsedCategory();

      if (this.config.showSubcategories) {
        this.updateSubcategoriesUI();
        const subcategoriesList = document.getElementById('subcategoriesList');
        if (subcategoriesList && this.subcategories.length > 0) {
          subcategoriesList.classList.remove('hidden');
        }
      }

      if (saveBtn) {
        saveBtn.disabled = false;
        saveBtn.textContent = '';
        saveBtn.appendChild(this.createSaveIcon());
        saveBtn.appendChild(document.createTextNode(' 保存'));
      }

      this.showStatus(`✅ 成功加载 ${this.categories.length} 个分类`, 'success');
    } catch (error) {
      console.error('Failed to load categories:', error);
      this.showStatus(`加载分类失败：${error.message}`, 'error');
    } finally {
      categorySelect.style.display = 'block';
      loadingEl.style.display = 'none';
    }
  }

  restoreLastUsedCategory() {
    const categorySelect = document.getElementById('categorySelect');
    if (!categorySelect) return;

    if (this.selectedCategory) {
      const exists = this.categories.some(c => c.id === this.selectedCategory);
      if (exists) {
        categorySelect.value = this.selectedCategory;
        if (this.config.showSubcategories) {
          this.updateSubcategoriesUI();
        }
        this.validateSaveForm();
      }
    }
  }

  updateCategoriesUI() {
    const categorySelect = document.getElementById('categorySelect');
    if (!categorySelect) return;

    // 清空并添加默认选项
    categorySelect.textContent = '';
    const defaultOption = document.createElement('option');
    defaultOption.value = '';
    defaultOption.textContent = '请选择分类';
    categorySelect.appendChild(defaultOption);

    const sortedCategories = this.categories
      .filter(cat => !cat.parentId)
      .sort((a, b) => {
        if (a.id === 'common') return -1;
        if (b.id === 'common') return 1;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });

    sortedCategories.forEach(cat => {
      const option = document.createElement('option');
      option.value = cat.id;
      option.textContent = cat.name;
      categorySelect.appendChild(option);
    });
  }

  updateSubcategoriesUI() {
    const subcategoriesList = document.getElementById('subcategoriesList');
    if (!subcategoriesList) return;

    subcategoriesList.textContent = '';
    const selectedCategoryId = this.selectedCategory || document.getElementById('categorySelect')?.value;

    if (!selectedCategoryId) {
      this.appendSubcategoryMessage(subcategoriesList, '请先选择一个顶级分类');
      return;
    }

    const currentSubcategories = this.subcategories.filter(subcat => subcat.parentId === selectedCategoryId);

    if (currentSubcategories.length === 0) {
      const parentCategory = this.categories.find(cat => cat.id === selectedCategoryId);
      const parentName = parentCategory ? parentCategory.name : '该分类';
      this.appendSubcategoryMessage(subcategoriesList, `${parentName} 暂无二级目录`);
      return;
    }

    const parentCategory = this.categories.find(cat => cat.id === selectedCategoryId);
    if (parentCategory) {
      const titleDiv = document.createElement('div');
      titleDiv.className = 'subcategory-title';
      titleDiv.textContent = `${parentCategory.name} 的二级目录`;
      subcategoriesList.appendChild(titleDiv);
    }

    currentSubcategories.forEach(subcat => {
      const itemDiv = document.createElement('div');
      itemDiv.className = 'subcategory-item';
      if (this.selectedSubcategory === subcat.id) {
        itemDiv.classList.add('selected');
      }

      const arrowSpan = document.createElement('span');
      arrowSpan.className = 'subcategory-arrow';
      arrowSpan.textContent = this.selectedSubcategory === subcat.id ? '▾' : '▸';
      const nameSpan = document.createElement('span');
      nameSpan.textContent = subcat.name;
      itemDiv.appendChild(arrowSpan);
      itemDiv.appendChild(nameSpan);

      itemDiv.addEventListener('click', (e) => {
        this.selectSubcategory(subcat, e.currentTarget);
      });

      subcategoriesList.appendChild(itemDiv);
    });
  }

  appendSubcategoryMessage(container, text) {
    const div = document.createElement('div');
    div.className = 'subcategory-empty';
    div.textContent = text;
    container.appendChild(div);
  }

  selectSubcategory(subcategory, target) {
    document.querySelectorAll('.subcategory-item').forEach(item => {
      item.classList.remove('selected');
      const arrow = item.querySelector('.subcategory-arrow');
      if (arrow) arrow.textContent = '▸';
    });

    target.classList.add('selected');
    const arrow = target.querySelector('.subcategory-arrow');
    if (arrow) arrow.textContent = '▾';

    this.selectedSubcategory = subcategory.id;
    this.selectedCategory = subcategory.parentId;
    this.saveLastUsedCategory();

    const categorySelect = document.getElementById('categorySelect');
    if (categorySelect) {
      categorySelect.value = subcategory.parentId;
    }

    this.validateSaveForm();
  }

  // ========== Save Bookmark ==========

  async saveBookmark() {
    let linkData;

    if (this.linkType === 'current') {
      if (!this.currentTab || !this.currentTab.url) {
        this.showStatus('无法获取当前页面信息', 'error');
        return;
      }

      linkData = {
        id: Date.now().toString(),
        title: this.sanitize(this.currentTab.title || '无标题'),
        url: this.currentTab.url,
        description: '',
        icon: this.currentTab.favIconUrl || '',
        categoryId: this.selectedSubcategory || this.selectedCategory || 'common',
        createdAt: Date.now()
      };
    } else {
      if (!this.customLink.title || !this.customLink.url) {
        this.showStatus('请填写标题和 URL', 'error');
        return;
      }

      let iconUrl = null;
      try {
        iconUrl = await this.getIconUrl(this.customLink.url, this.customLink.iconType, this.customLink.icon);
      } catch (error) {
        console.error('Failed to get icon URL:', error);
      }

      linkData = {
        id: Date.now().toString(),
        title: this.sanitize(this.customLink.title),
        url: this.customLink.url,
        description: this.sanitize(this.customLink.description),
        icon: iconUrl || '',
        categoryId: this.selectedSubcategory || this.selectedCategory || 'common',
        createdAt: Date.now()
      };
    }

    const saveBtn = document.getElementById('saveBtn');
    saveBtn.disabled = true;
    this.setButtonLoading(saveBtn, '保存中...');
    this.showStatus('正在保存...', 'testing');

    try {
      const apiUrl = this.getApiUrl();
      const targetCategoryId = this.selectedSubcategory || this.selectedCategory || 'common';

      const getResponse = await this.fetchWithTimeout(
        `${apiUrl}?getConfig=links&category=${encodeURIComponent(targetCategoryId)}`,
        { method: 'GET', headers: this.createAuthHeaders() },
        10000
      );

      if (!getResponse.ok) {
        throw new Error(`获取现有数据失败 (${getResponse.status})`);
      }

      let categoryLinks = await getResponse.json();
      if (!Array.isArray(categoryLinks)) categoryLinks = [];

      categoryLinks.push(linkData);

      const response = await this.fetchWithTimeout(apiUrl, {
        method: 'POST',
        headers: this.createAuthHeaders(),
        body: JSON.stringify({
          saveConfig: 'links',
          categoryId: targetCategoryId,
          links: categoryLinks
        })
      }, 10000);

      if (response.ok) {
        let categoryName = '默认分类';
        if (this.selectedSubcategory) {
          const subcat = this.subcategories.find(cat => cat.id === this.selectedSubcategory);
          if (subcat) {
            const parent = this.categories.find(cat => cat.id === subcat.parentId);
            categoryName = parent ? `${parent.name} > ${subcat.name}` : subcat.name;
          }
        } else if (this.selectedCategory) {
          const cat = this.categories.find(cat => cat.id === this.selectedCategory);
          categoryName = cat ? cat.name : '默认分类';
        }

        if (this.linkType === 'custom') {
          this.resetCustomForm();
        }

        this.showStatus(`✅ 已保存到：${categoryName}`, 'success');
        setTimeout(() => window.close(), 2000);
      } else {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.message || `保存失败 (${response.status})`);
      }
    } catch (error) {
      console.error('Save bookmark failed:', error);
      this.showStatus(`❌ ${error.message}`, 'error');
    } finally {
      saveBtn.disabled = false;
      saveBtn.textContent = '';
      saveBtn.appendChild(this.createSaveIcon());
      saveBtn.appendChild(document.createTextNode(' 保存'));
    }
  }

  resetCustomForm() {
    document.getElementById('customTitle').value = '';
    document.getElementById('customUrl').value = '';
    document.getElementById('customDescription').value = '';
    document.getElementById('customIcon').value = '';
    document.getElementById('iconType').value = 'faviconextractor';
    const iconPreview = document.getElementById('iconPreview');
    if (iconPreview) {
      iconPreview.textContent = '';
      const span = document.createElement('span');
      span.className = 'icon-preview-placeholder';
      span.textContent = '图标预览';
      iconPreview.appendChild(span);
    }
    document.getElementById('customIcon').style.display = 'none';
    this.customLink = { title: '', url: '', description: '', icon: '', iconType: 'faviconextractor' };
  }

  // ========== URL 净化 ==========

  cleanUrl(url) {
    try {
      const urlObj = new URL(url);
      // 只保留 origin + pathname，去除所有 query 参数和 hash
      let cleaned = urlObj.origin + urlObj.pathname;
      // 去除末尾多余的 /（但保留根路径的 /）
      if (cleaned.endsWith('/') && cleaned !== urlObj.origin + '/') {
        cleaned = cleaned.slice(0, -1);
      }
      return cleaned;
    } catch {
      return url;
    }
  }

  handleCleanUrl() {
    if (!this.currentTab || !this.currentTab.url) return;
    const cleaned = this.cleanUrl(this.currentTab.url);
    this.currentTab.url = cleaned;
    document.getElementById('pageUrl').textContent = cleaned;
    this.showStatus('✅ 已去除追踪参数', 'success');
  }

  // ========== Icon ==========

  toggleIconInput(iconType) {
    const customIconInput = document.getElementById('customIcon');
    if (!customIconInput) return;

    if (iconType === 'customapi' || iconType === 'customurl') {
      customIconInput.style.display = 'block';
      customIconInput.placeholder = iconType === 'customapi'
        ? '输入自定义 API 地址（可选）'
        : '输入自定义图标 URL（可选）';
    } else {
      customIconInput.style.display = 'none';
    }
  }

  async previewIcon() {
    const iconPreview = document.getElementById('iconPreview');
    if (!iconPreview) return;

    const url = this.customLink.url;
    if (!url) {
      this.showStatus('请先输入 URL', 'error');
      return;
    }

    // 清空并显示加载中
    iconPreview.textContent = '';
    const spinner = document.createElement('div');
    spinner.className = 'spinner';
    spinner.style.cssText = 'width:16px;height:16px;';
    const loadingText = document.createElement('span');
    loadingText.className = 'icon-preview-placeholder';
    loadingText.textContent = '获取中...';
    iconPreview.appendChild(spinner);
    iconPreview.appendChild(loadingText);

    try {
      const iconUrl = await this.getIconUrl(url, this.customLink.iconType, this.customLink.icon);
      iconPreview.textContent = '';
      if (iconUrl) {
        const img = document.createElement('img');
        img.src = iconUrl;
        img.alt = 'Icon';
        img.className = 'icon-preview-img';
        img.addEventListener('error', () => {
          img.style.display = 'none';
          errorText.style.display = 'inline';
        });
        const errorText = document.createElement('span');
        errorText.className = 'icon-preview-placeholder';
        errorText.style.display = 'none';
        errorText.textContent = '无法加载图标';
        iconPreview.appendChild(img);
        iconPreview.appendChild(errorText);
      } else {
        const span = document.createElement('span');
        span.className = 'icon-preview-placeholder';
        span.textContent = '无法获取图标';
        iconPreview.appendChild(span);
      }
    } catch (error) {
      iconPreview.textContent = '';
      const span = document.createElement('span');
      span.className = 'icon-preview-placeholder';
      span.textContent = '获取图标失败';
      iconPreview.appendChild(span);
    }
  }

  async getIconUrl(url, iconType, customValue) {
    let domain;
    try {
      domain = new URL(url).hostname;
    } catch (error) {
      return null;
    }

    switch (iconType) {
      case 'faviconextractor':
        return `https://www.faviconextractor.com/favicon/${domain}?larger=true`;
      case 'google':
        return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
      case 'customapi':
        if (customValue) {
          try {
            const response = await this.fetchWithTimeout(
              `${customValue}?url=${encodeURIComponent(url)}`,
              {},
              5000
            );
            if (response.ok) {
              const data = await response.json();
              return data.icon || data.url || data.favicon;
            }
          } catch (error) {
            console.error('Custom API failed:', error);
          }
        }
        return null;
      case 'customurl':
        return customValue || null;
      default:
        return null;
    }
  }

  // ========== Status ==========

  showStatus(message, type = '') {
    const statusDiv = document.getElementById('status');
    if (!statusDiv) return;

    statusDiv.textContent = message;
    statusDiv.className = `status ${type}`;

    if (type === 'success' || type === 'error') {
      setTimeout(() => {
        if (statusDiv.textContent === message) {
          statusDiv.textContent = '';
          statusDiv.className = 'status';
        }
      }, 4000);
    }

    if (type === 'testing') {
      setTimeout(() => {
        if (statusDiv.textContent === message) {
          statusDiv.textContent = '';
          statusDiv.className = 'status';
        }
      }, 8000);
    }
  }
}

// 初始化
document.addEventListener('DOMContentLoaded', () => {
  new FavoriteExtension();
});
