(function() {
	var menuButton = document.querySelector('[data-docs-menu]');
	var primaryNavigation = document.getElementById('primary-navigation');
	var topbar = document.querySelector('.docs-topbar');
	if (menuButton && primaryNavigation && topbar) {
		var setMenuOpen = function(isOpen, restoreFocus) {
			primaryNavigation.classList.toggle('is-open', isOpen);
			topbar.classList.toggle('is-menu-open', isOpen);
			document.documentElement.classList.toggle('docs-menu-open', isOpen);
			menuButton.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
			menuButton.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
			if (isOpen) {
				window.requestAnimationFrame(function() {
					var firstLink = primaryNavigation.querySelector('a');
					if (firstLink) {
						firstLink.focus();
					}
				});
			} else if (restoreFocus) {
				menuButton.focus();
			}
		};

		menuButton.addEventListener('click', function() {
			setMenuOpen(menuButton.getAttribute('aria-expanded') !== 'true', false);
		});

		primaryNavigation.querySelectorAll('a').forEach(function(link) {
			link.addEventListener('click', function() {
				setMenuOpen(false, false);
			});
		});

		document.addEventListener('keydown', function(event) {
			if (menuButton.getAttribute('aria-expanded') !== 'true') {
				return;
			}
			if (event.key === 'Escape') {
				event.preventDefault();
				setMenuOpen(false, true);
				return;
			}
			if (event.key !== 'Tab') {
				return;
			}
			var focusable = Array.prototype.slice.call(topbar.querySelectorAll('a, button, input'))
				.filter(function(element) { return !element.disabled && element.offsetParent !== null; });
			if (!focusable.length) {
				return;
			}
			var first = focusable[0];
			var last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		});

		var desktopNavigation = window.matchMedia('(min-width: 52.01rem)');
		var resetDesktopNavigation = function(event) {
			if (event.matches) {
				setMenuOpen(false, false);
			}
		};
		if (desktopNavigation.addEventListener) {
			desktopNavigation.addEventListener('change', resetDesktopNavigation);
		} else {
			desktopNavigation.addListener(resetDesktopNavigation);
		}
	}

	document.querySelectorAll('.docs-sidebar a').forEach(function(link) {
		var currentPath = window.location.pathname.replace(/index\.html$/, '');
		var target = new URL(link.href);
		if (target.origin === window.location.origin && currentPath === target.pathname.replace(/index\.html$/, '')) {
			link.setAttribute('aria-current', 'page');
		}
	});

	var input = document.getElementById('docs-search');
	var panel = document.getElementById('docs-search-results');
	var index = null;
	var indexRequest = null;
	var searchActive = false;

	var normalizeItem = function(item) {
		if (!item || typeof item.title !== 'string' || typeof item.url !== 'string') {
			return null;
		}
		var target;
		try {
			target = new URL(item.url, window.location.href);
		} catch (error) {
			return null;
		}
		if (target.origin !== window.location.origin || !/^https?:$/.test(target.protocol) || target.username || target.password) {
			return null;
		}
		var words = [item.title, item.description, item.section, item.audience, item.difficulty, item.status, item.version, item.text];
		var tags = Array.isArray(item.tags) ? item.tags : [];
		var headings = Array.isArray(item.headings) ? item.headings : [];
		return {
			url: target.href,
			title: item.title,
			description: item.description || item.section || item.route || '',
			text: words.concat(tags, headings).filter(function(word) { return typeof word === 'string'; }).join(' ').toLowerCase()
		};
	};

	var render = function(items, query, emptyMessage) {
		if (!panel) {
			return;
		}
		if (!query) {
			panel.classList.remove('is-open');
			panel.replaceChildren();
			return;
		}
		if (!items.length) {
			panel.replaceChildren();
			var empty = document.createElement('p');
			empty.className = 'docs-search-empty';
			empty.textContent = emptyMessage || 'No results found.';
			panel.appendChild(empty);
			panel.classList.add('is-open');
			return;
		}
		var fragment = document.createDocumentFragment();
		items.slice(0, 8).forEach(function(item) {
			var link = document.createElement('a');
			var title = document.createElement('strong');
			var summary = document.createElement('span');
			link.href = item.url;
			title.textContent = item.title;
			summary.textContent = item.description;
			link.append(title, summary);
			fragment.appendChild(link);
		});
		panel.replaceChildren(fragment);
		panel.classList.add('is-open');
	};

	var search = function(query) {
		var q = query.trim().toLowerCase();
		if (!q) {
			return [];
		}
		var results = [];
		for (var i = 0; i < index.length && results.length < 8; i += 1) {
			if (index[i].text.indexOf(q) >= 0) {
				results.push(index[i]);
			}
		}
		return results;
	};

	if (input && panel) {
		input.addEventListener('input', function() {
			searchActive = true;
			var query = input.value.trim();
			if (!query || index) {
				render(query ? search(query) : [], query);
				return;
			}

			render([], query, 'Loading search…');
			if (indexRequest) {
				return;
			}
			indexRequest = fetch('/assets/js/docs-search-index.json', { mode: 'same-origin', redirect: 'error' })
				.then(function(response) {
					if (!response.ok) {
						throw new Error('Search index request failed');
					}
					return response.json();
				})
				.then(function(payload) {
					if (!payload || payload.schema_version !== 'docs-search/v1' || !Array.isArray(payload.items)) {
						throw new Error('Invalid search index');
					}
					index = payload.items.map(normalizeItem).filter(Boolean);
					if (searchActive) {
						render(search(input.value), input.value.trim());
					}
				})
				.catch(function() {
					if (searchActive) {
						render([], input.value.trim(), 'Search is unavailable. Try your search again.');
					}
				})
				.finally(function() { indexRequest = null; });
		});
		input.addEventListener('keydown', function(event) {
			if (event.key === 'Escape') {
				searchActive = false;
				input.value = '';
				render([], '');
			}
		});
		document.addEventListener('click', function(event) {
			if (!panel.contains(event.target) && event.target !== input) {
				searchActive = false;
				panel.classList.remove('is-open');
			}
		});
	}

	var legacyCopyText = function(text) {
		return new Promise(function(resolve, reject) {
			var textarea = document.createElement('textarea');
			textarea.value = text;
			textarea.setAttribute('readonly', '');
			textarea.style.position = 'fixed';
			textarea.style.opacity = '0';
			document.body.appendChild(textarea);
			textarea.select();
			try {
				if (!document.execCommand('copy')) {
					throw new Error('Copy command was rejected');
				}
				resolve();
			} catch (error) {
				reject(error);
			} finally {
				document.body.removeChild(textarea);
			}
		});
	};

	var copyText = function(text) {
		return legacyCopyText(text).catch(function() {
			if (navigator.clipboard && window.isSecureContext) {
				return navigator.clipboard.writeText(text);
			}
			return Promise.reject(new Error('Clipboard access is unavailable'));
		});
	};

	var bindCopyButton = function(button, block) {
		var text = block.textContent;
		var resetLabel;
		button.addEventListener('click', function() {
			window.clearTimeout(resetLabel);
			copyText(text).then(function() {
				button.textContent = 'Copied';
				resetLabel = window.setTimeout(function() { button.textContent = 'Copy'; }, 3000);
			}).catch(function() {
				var selection = window.getSelection();
				var range = document.createRange();
				range.selectNodeContents(block);
				if (block.contains(button)) {
					range.setEndBefore(button);
				}
				selection.removeAllRanges();
				selection.addRange(range);
				button.textContent = 'Select and copy';
			});
		});
	};

	document.querySelectorAll('[data-copy-code]').forEach(function(button) {
		var container = button.closest('.sk-code-block') || button.parentElement;
		var block = container ? container.querySelector('pre code, pre') : null;
		if (block) {
			bindCopyButton(button, block);
		}
	});

	document.querySelectorAll('pre').forEach(function(block) {
		if (block.closest('.sk-code-block') && block.closest('.sk-code-block').querySelector('[data-copy-code]')) {
			return;
		}
		var button = document.createElement('button');
		button.type = 'button';
		button.className = 'copy-code-button';
		button.textContent = 'Copy';
		bindCopyButton(button, block.querySelector('code') || block);
		block.appendChild(button);
	});

	document.querySelectorAll('.docs-body h2, .docs-body h3').forEach(function(heading) {
		if (heading.id) {
			return;
		}
		var slug = heading.textContent.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
		var candidate = slug;
		var count = 2;
		while (document.getElementById(candidate)) {
			candidate = slug + '-' + count;
			count += 1;
		}
		heading.id = candidate;
	});
})();
