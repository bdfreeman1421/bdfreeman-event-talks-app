// Global State
let state = {
    notes: [],
    filteredNotes: [],
    activeCategory: 'all',
    searchQuery: '',
    sortBy: 'newest',
    selectedNote: null
};

// DOM Elements
const elements = {
    notesFeed: document.getElementById('notes-feed'),
    loadingState: document.getElementById('loading-state'),
    errorState: document.getElementById('error-state'),
    errorMessage: document.getElementById('error-message'),
    emptyState: document.getElementById('empty-state'),
    refreshBtn: document.getElementById('refresh-btn'),
    refreshSpinner: document.getElementById('refresh-spinner'),
    refreshIcon: document.getElementById('refresh-icon'),
    retryBtn: document.getElementById('retry-btn'),
    themeToggleBtn: document.getElementById('theme-toggle-btn'),
    searchInput: document.getElementById('search-input'),
    categoryFilters: document.getElementById('category-filters'),
    sortSelect: document.getElementById('sort-select'),
    feedMetaText: document.getElementById('feed-meta-text'),
    
    // Stats elements
    statTotal: document.getElementById('stat-total'),
    statFeatures: document.getElementById('stat-features'),
    statIssues: document.getElementById('stat-issues'),
    statDays: document.getElementById('stat-days'),
    
    // Category counts
    countAll: document.getElementById('count-all'),
    countFeature: document.getElementById('count-feature'),
    countChange: document.getElementById('count-change'),
    countDeprecation: document.getElementById('count-deprecation'),
    countIssue: document.getElementById('count-issue'),
    countGeneral: document.getElementById('count-general'),
    
    // Modal elements
    tweetModal: document.getElementById('tweet-modal'),
    modalCloseBtn: document.getElementById('modal-close-btn'),
    modalUpdatePreview: document.getElementById('modal-update-preview'),
    modalUpdateLabel: document.getElementById('modal-update-label'),
    tweetTextarea: document.getElementById('tweet-textarea'),
    charCounter: document.getElementById('char-counter'),
    modalCopyBtn: document.getElementById('modal-copy-btn'),
    modalTweetBtn: document.getElementById('modal-tweet-btn'),
    
    // Toast
    toastContainer: document.getElementById('toast-container')
};

// Initialize Application
document.addEventListener('DOMContentLoaded', () => {
    initTheme();
    fetchNotes();
    setupEventListeners();
});

// Theme Logic
function initTheme() {
    const savedTheme = localStorage.getItem('theme');
    const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    
    let theme = 'dark'; // Default to dark for a sleek, modern look
    if (savedTheme) {
        theme = savedTheme;
    } else if (!systemPrefersDark) {
        theme = 'light';
    }
    
    setTheme(theme);
}

function setTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('theme', theme);
    
    // Update theme toggle icon
    if (theme === 'dark') {
        elements.themeToggleBtn.innerHTML = '<i data-lucide="sun" class="sun-icon"></i>';
        elements.themeToggleBtn.title = 'Switch to Light Mode';
    } else {
        elements.themeToggleBtn.innerHTML = '<i data-lucide="moon" class="moon-icon"></i>';
        elements.themeToggleBtn.title = 'Switch to Dark Mode';
    }
    lucide.createIcons();
}

function toggleTheme() {
    const currentTheme = document.documentElement.getAttribute('data-theme');
    const newTheme = currentTheme === 'dark' ? 'light' : 'dark';
    setTheme(newTheme);
}

// Fetch Data from Flask API
async function fetchNotes(forceRefresh = false) {
    showState('loading');
    elements.refreshBtn.disabled = true;
    if (forceRefresh) {
        elements.refreshSpinner.style.display = 'inline-block';
        elements.refreshIcon.style.display = 'none';
    }

    try {
        const url = `/api/notes?refresh=${forceRefresh}`;
        const response = await fetch(url);
        const data = await response.json();

        if (data.success) {
            state.notes = data.notes;
            
            // Format statistics using full note list
            updateSidebarStats();
            
            // Apply current filters & rendering
            applyFilters();
            
            if (forceRefresh) {
                showToast('Release notes successfully updated!');
            }
        } else {
            throw new Error(data.error || 'Failed to fetch release notes.');
        }
    } catch (error) {
        console.error('Fetch Error:', error);
        elements.errorMessage.textContent = error.message || 'Could not fetch feed. Check your connection or retry.';
        showState('error');
    } finally {
        elements.refreshBtn.disabled = false;
        elements.refreshSpinner.style.display = 'none';
        elements.refreshIcon.style.display = 'inline-block';
    }
}

// Update Sidebar Numbers
function updateSidebarStats() {
    // Total count
    elements.statTotal.textContent = state.notes.length;
    
    // Count features, issues
    const features = state.notes.filter(n => n.type.toLowerCase() === 'feature').length;
    const issues = state.notes.filter(n => n.type.toLowerCase() === 'issue').length;
    
    elements.statFeatures.textContent = features;
    elements.statIssues.textContent = issues;
    
    // Days logged (unique dates)
    const uniqueDates = new Set(state.notes.map(n => n.date));
    elements.statDays.textContent = uniqueDates.size;
    
    // Update individual category filter pill counts
    elements.countAll.textContent = state.notes.length;
    elements.countFeature.textContent = features;
    elements.countChange.textContent = state.notes.filter(n => n.type.toLowerCase() === 'change').length;
    elements.countDeprecation.textContent = state.notes.filter(n => n.type.toLowerCase() === 'deprecation').length;
    elements.countIssue.textContent = issues;
    elements.countGeneral.textContent = state.notes.filter(n => n.type.toLowerCase() === 'general').length;
}

// Helper to switch views (loading/error/empty/feed)
function showState(view) {
    elements.loadingState.style.display = view === 'loading' ? 'flex' : 'none';
    elements.errorState.style.display = view === 'error' ? 'flex' : 'none';
    elements.emptyState.style.display = view === 'empty' ? 'flex' : 'none';
    elements.notesFeed.style.display = view === 'feed' ? 'block' : 'none';
}

// Setup Filters and Searches
function applyFilters() {
    let result = [...state.notes];
    
    // Apply Category Filter
    if (state.activeCategory !== 'all') {
        result = result.filter(note => note.type.toLowerCase() === state.activeCategory);
    }
    
    // Apply Search Query
    if (state.searchQuery.trim() !== '') {
        const query = state.searchQuery.toLowerCase().trim();
        result = result.filter(note => 
            note.text.toLowerCase().includes(query) || 
            note.date.toLowerCase().includes(query) || 
            note.type.toLowerCase().includes(query)
        );
    }
    
    // Apply Sort Order (Python API returns newest first)
    if (state.sortBy === 'oldest') {
        result.reverse(); // simple reverse since list is originally sorted newest first
    }
    
    state.filteredNotes = result;
    
    // Update UI Meta text
    updateMetaText();
    
    // Render
    if (state.filteredNotes.length === 0) {
        showState('empty');
    } else {
        renderNotes();
        showState('feed');
    }
}

function updateMetaText() {
    const count = state.filteredNotes.length;
    const catName = state.activeCategory === 'all' ? 'total' : state.activeCategory + 's';
    
    let text = `Showing ${count} ${catName}`;
    if (state.searchQuery) {
        text += ` matching "${state.searchQuery}"`;
    }
    elements.feedMetaText.textContent = text;
}

// Render Release Note Cards
function renderNotes() {
    elements.notesFeed.innerHTML = '';
    
    state.filteredNotes.forEach(note => {
        const card = document.createElement('article');
        card.className = `note-card card-${note.type.toLowerCase()}`;
        card.id = `card-${note.id}`;
        
        // Match badge style class
        const badgeClass = `badge-${note.type.toLowerCase()}`;
        
        card.innerHTML = `
            <div class="card-top">
                <div class="card-meta">
                    <span class="badge ${badgeClass}">${note.type}</span>
                    <span class="note-date">${note.date}</span>
                </div>
                <div class="card-actions">
                    <button class="btn-icon-only copy-card-btn" title="Copy Text" data-id="${note.id}">
                        <i data-lucide="copy"></i>
                    </button>
                    <button class="btn btn-secondary btn-tweet" data-id="${note.id}">
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>
                        <span>Tweet</span>
                    </button>
                </div>
            </div>
            <div class="card-content">
                ${note.html}
            </div>
        `;
        
        elements.notesFeed.appendChild(card);
    });
    
    // Bind dynamic card actions
    document.querySelectorAll('.btn-tweet').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const noteId = e.currentTarget.getAttribute('data-id');
            openTweetModal(noteId);
        });
    });
    
    document.querySelectorAll('.copy-card-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            const noteId = e.currentTarget.getAttribute('data-id');
            copyCardText(noteId);
        });
    });
    
    lucide.createIcons();
}

// Copy Card Plain Text to Clipboard
function copyCardText(noteId) {
    const note = state.notes.find(n => n.id === noteId);
    if (!note) return;
    
    const copyString = `BigQuery ${note.type} (${note.date}): ${note.text}\n\nRead more: ${note.link}`;
    
    navigator.clipboard.writeText(copyString).then(() => {
        showToast('Update details copied to clipboard!');
    }).catch(err => {
        console.error('Copy failed:', err);
        showToast('Failed to copy to clipboard.');
    });
}

// Modal and Tweet Draft Controls
function openTweetModal(noteId) {
    const note = state.notes.find(n => n.id === noteId);
    if (!note) return;
    
    state.selectedNote = note;
    
    // Set preview details
    elements.modalUpdateLabel.textContent = `BigQuery ${note.type} • ${note.date}`;
    elements.modalUpdatePreview.textContent = note.text;
    
    // Draft tweet text
    const draftText = generateTweetDraft(note);
    elements.tweetTextarea.value = draftText;
    
    updateCharCount();
    
    // Activate modal
    elements.tweetModal.classList.add('active');
    elements.tweetTextarea.focus();
}

function closeTweetModal() {
    elements.tweetModal.classList.remove('active');
    state.selectedNote = null;
}

function generateTweetDraft(note) {
    const titlePrefix = `BigQuery ${note.type} (${note.date}): `;
    const linkSuffix = `\n\n${note.link}`;
    
    // Tweet limit is 280 characters
    const maxLen = 280;
    const reservedLen = titlePrefix.length + linkSuffix.length;
    const allowedTextLen = maxLen - reservedLen;
    
    let text = note.text;
    if (text.length > allowedTextLen) {
        text = text.substring(0, allowedTextLen - 3) + '...';
    }
    
    return `${titlePrefix}${text}${linkSuffix}`;
}

function updateCharCount() {
    const len = elements.tweetTextarea.value.length;
    const remaining = 280 - len;
    
    elements.charCounter.textContent = `${remaining} characters remaining`;
    
    // Add warning/danger styling
    elements.charCounter.className = 'char-counter';
    if (remaining < 0) {
        elements.charCounter.classList.add('danger');
        elements.modalTweetBtn.disabled = true;
    } else if (remaining < 25) {
        elements.charCounter.classList.add('warning');
        elements.modalTweetBtn.disabled = false;
    } else {
        elements.modalTweetBtn.disabled = false;
    }
}

function executeTweet() {
    const tweetText = elements.tweetTextarea.value;
    const encodedText = encodeURIComponent(tweetText);
    const twitterIntentUrl = `https://twitter.com/intent/tweet?text=${encodedText}`;
    
    window.open(twitterIntentUrl, '_blank', 'noopener,noreferrer');
    
    closeTweetModal();
    showToast('Redirecting to X / Twitter to share!');
}

function copyDraftToClipboard() {
    const draftText = elements.tweetTextarea.value;
    navigator.clipboard.writeText(draftText).then(() => {
        showToast('Tweet draft copied to clipboard!');
    }).catch(err => {
        console.error('Draft copy failed:', err);
    });
}

// Toast Notifications System
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `
        <i data-lucide="info" style="width: 16px; height: 16px;"></i>
        <span>${message}</span>
    `;
    
    elements.toastContainer.appendChild(toast);
    lucide.createIcons();
    
    // Fade out after 2.5 seconds
    setTimeout(() => {
        toast.classList.add('toast-out');
        // Remove from DOM after transition finishes
        toast.addEventListener('animationend', () => {
            toast.remove();
        });
    }, 2500);
}

// Set up DOM Event Listeners
function setupEventListeners() {
    // Manual Refresh
    elements.refreshBtn.addEventListener('click', () => {
        fetchNotes(true);
    });
    
    // Error state retry
    elements.retryBtn.addEventListener('click', () => {
        fetchNotes(true);
    });
    
    // Theme toggle
    elements.themeToggleBtn.addEventListener('click', toggleTheme);
    
    // Realtime Search
    let searchTimeout;
    elements.searchInput.addEventListener('input', (e) => {
        clearTimeout(searchTimeout);
        searchTimeout = setTimeout(() => {
            state.searchQuery = e.target.value;
            applyFilters();
        }, 150); // debounce typing
    });
    
    // Category filters clicking
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', (e) => {
            // Remove active class from all
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            // Add to clicked
            e.currentTarget.classList.add('active');
            
            state.activeCategory = e.currentTarget.getAttribute('data-category');
            applyFilters();
        });
    });
    
    // Sorting
    elements.sortSelect.addEventListener('change', (e) => {
        state.sortBy = e.target.value;
        applyFilters();
    });
    
    // Modal Close
    elements.modalCloseBtn.addEventListener('click', closeTweetModal);
    elements.tweetModal.addEventListener('click', (e) => {
        if (e.target === elements.tweetModal) {
            closeTweetModal();
        }
    });
    
    // Tweet Textarea Typing
    elements.tweetTextarea.addEventListener('input', updateCharCount);
    
    // Modal buttons
    elements.modalCopyBtn.addEventListener('click', copyDraftToClipboard);
    elements.modalTweetBtn.addEventListener('click', executeTweet);
    
    // Keyboard navigation: Close modal on Esc
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape' && elements.tweetModal.classList.contains('active')) {
            closeTweetModal();
        }
    });
}
