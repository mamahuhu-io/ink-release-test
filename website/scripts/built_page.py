"""HTML facts collected by the built-site auditor."""
from html.parser import HTMLParser
import json
import re

class Page(HTMLParser):

    def __init__(self, path):
        super().__init__()
        self.lang = None
        self.links = []
        self.ids = set()
        self.switches = []
        self.headings = []
        self.text = []
        self.search_fields = 0
        self.duplicate_ids = []
        self.header = False
        self.current_navigation = []
        self.menu_buttons = []
        self.menu_panels = {}
        self.heading_pairs = []
        self.article_heading_ids = []
        self.theme_options = []
        self.theme_samples = 0
        self.repository_links = []
        self.redirect = None
        self.feed(path.read_text())

    def handle_endtag(self, tag):
        if tag == 'header':
            self.header = False

    def handle_data(self, data):
        self.text.append(data)

    def handle_starttag(self, tag, attrs):
        props = dict(attrs)
        if tag == 'meta' and props.get('http-equiv') == 'refresh':
            self.redirect = props.get('content', '').partition('url=')[2]
        self._record_structure(tag, props)
        self._record_classes(props)
        self._record_headings(tag, props)
        self._record_links(tag, props)

    def _record_structure(self, tag, props):
        if tag == 'html':
            self.lang = props.get('lang')
        if props.get('id'):
            if props['id'] in self.ids:
                self.duplicate_ids.append(props['id'])
            self.ids.add(props['id'])
        if tag == 'header':
            self.header = True
        if self.header and tag == 'a' and props.get('aria-current'):
            self.current_navigation.append(props.get('href'))

    def _record_classes(self, props):
        classes = props.get('class', '').split()
        if 'data-repository-link' in props:
            self.repository_links.append(props)
        if 'theme-preview-option' in classes:
            self.theme_options.append(props.get('aria-pressed'))
        if 'theme-preview-sample' in classes:
            self.theme_samples += 1
        if 'mobile-menu-toggle' in classes:
            self.menu_buttons.append(props)
        if 'mobile-menu-panel' in classes:
            self.menu_panels[props.get('id')] = props

    def _record_headings(self, tag, props):
        if re.fullmatch('h[1-6]', tag) and props.get('id'):
            self.article_heading_ids.append(props['id'])
        if tag == 'h1':
            self.headings.append(props)
        if tag == 'input' and props.get('type') == 'search':
            self.search_fields += 1

    def _record_links(self, tag, props):
        if tag in ('a', 'link', 'img', 'script'):
            link = props.get('href') or props.get('src')
            if link:
                self.links.append(link)
        if tag == 'a' and 'language-switch' in props.get('class', '').split():
            self.switches.append(props.get('href'))
            self.heading_pairs = json.loads(props.get('data-heading-pairs', '[]'))
