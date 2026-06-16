import time
from flask import Flask, render_template, jsonify, request
import feedparser
import requests
from bs4 import BeautifulSoup

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

# In-memory cache for feed data
cache = {
    "data": None,
    "last_fetched": 0
}
CACHE_DURATION = 600  # 10 minutes cache duration in seconds

def parse_feed_content(feed_url):
    """Fetches and parses the RSS/Atom feed, splitting updates into individual items."""
    try:
        # Fetch raw XML first to bypass potential feedparser user-agent blocks if any
        headers = {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
        }
        response = requests.get(feed_url, headers=headers, timeout=15)
        response.raise_for_status()
        
        # Parse with feedparser
        feed = feedparser.parse(response.content)
        
        updates = []
        
        for entry in feed.entries:
            date_str = entry.get('title', 'Unknown Date')
            updated_raw = entry.get('updated', '')
            link = entry.get('link', '')
            entry_id = entry.get('id', '')
            
            # Content is typically in content[0].value or summary
            content_html = ""
            if 'content' in entry and len(entry.content) > 0:
                content_html = entry.content[0].value
            elif 'summary' in entry:
                content_html = entry.summary
                
            if not content_html:
                continue
                
            soup = BeautifulSoup(content_html, 'html.parser')
            
            current_type = None
            current_html_elements = []
            current_text_segments = []
            
            # Helper to add parsed update
            def add_update(update_type, html_elements, text_segments, index):
                html_content = "".join(str(e) for e in html_elements).strip()
                text_content = " ".join(text_segments).strip()
                
                # Clean up multiple spaces and newlines
                text_content = " ".join(text_content.split())
                
                if html_content or text_content:
                    # Construct a unique ID for the update
                    update_id = f"{entry_id}_{index}"
                    updates.append({
                        "id": update_id,
                        "date": date_str,
                        "date_raw": updated_raw,
                        "type": update_type or "General",
                        "html": html_content,
                        "text": text_content,
                        "link": link
                    })

            index = 0
            for element in soup.contents:
                if element.name == 'h3':
                    # Save the previous update before starting the next one
                    if current_type or current_html_elements:
                        add_update(current_type, current_html_elements, current_text_segments, index)
                        index += 1
                    current_type = element.get_text().strip()
                    current_html_elements = []
                    current_text_segments = []
                elif element.name is not None:
                    current_html_elements.append(element)
                    current_text_segments.append(element.get_text())
            
            # Save the final update for this entry
            if current_type or current_html_elements:
                add_update(current_type, current_html_elements, current_text_segments, index)
                
        return updates, None
    except Exception as e:
        return [], str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/notes')
def get_notes():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    current_time = time.time()
    
    # Check cache
    if not force_refresh and cache["data"] is not None and (current_time - cache["last_fetched"] < CACHE_DURATION):
        return jsonify({
            "success": True,
            "source": "cache",
            "last_fetched": cache["last_fetched"],
            "notes": cache["data"]
        })
        
    # Fetch and parse
    notes, error = parse_feed_content(FEED_URL)
    
    if error:
        # If fetch fails but we have cached data, return the cached data with a warning
        if cache["data"] is not None:
            return jsonify({
                "success": False,
                "error": f"Failed to fetch fresh data: {error}. Serving cached copy.",
                "source": "cache_fallback",
                "last_fetched": cache["last_fetched"],
                "notes": cache["data"]
            })
        return jsonify({
            "success": False,
            "error": error,
            "notes": []
        }), 500
        
    # Update cache
    cache["data"] = notes
    cache["last_fetched"] = current_time
    
    return jsonify({
        "success": True,
        "source": "network",
        "last_fetched": current_time,
        "notes": notes
    })

if __name__ == '__main__':
    app.run(debug=True, host='127.0.0.1', port=5000)
