"""Check bilingual routes, content integrity and built local links."""
import hashlib
import json
from pathlib import Path
import re
import subprocess
from urllib.parse import unquote, urlsplit
from built_page import Page
ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / 'dist'

def required_routes(pages, errors):
    for prefix in ['', 'zh/']:
        for route in ['docs/guides/connect-external-ai', 'docs/reference/mcp', 'docs/troubleshooting/mcp-connection']:
            if DIST / prefix / route / 'index.html' not in pages:
                errors.append(f'Missing MCP route: /{prefix}{route}/')
    for prefix in ['', 'zh/']:
        for route in ['themes', 'themes/ink', 'themes/paper', 'themes/slate', 'docs/themes/create', 'docs/themes/packages', 'docs/themes/reference']:
            if DIST / prefix / route / 'index.html' not in pages:
                errors.append(f'Missing theme route: /{prefix}{route}/')

def repository_url():
    repository_url = json.loads(subprocess.check_output(['node', '--input-type=module', '-e', "import { githubUrl } from './src/lib/site-config.mjs'; console.log(JSON.stringify(githubUrl ?? null));"], cwd=ROOT, text=True))
    return repository_url

def legacy_redirect(path, page, pages, relative, errors):
    target_url = '/' + relative.removeprefix('en/').removesuffix('index.html')
    target_file = DIST / relative.removeprefix('en/')
    if page.redirect != target_url or target_file not in pages or pages[target_file].lang != 'en':
        errors.append(f'{relative}: invalid legacy English redirect')
    raw_redirect = path.read_text()
    if 'window.location.search' not in raw_redirect or 'window.location.hash' not in raw_redirect:
        errors.append(f'{relative}: redirect does not preserve query/fragment')

def repository_placements(route_key):
    placements = ['footer']
    if route_key == 'index.html':
        placements.append('home')
    if route_key == 'download/index.html':
        placements.append('download')
    if route_key == 'docs/reference/contribute/index.html':
        placements.append('contribute')
    return placements

def repository_links(page, route_key, repository_url, relative, errors):
    placements = repository_placements(route_key)
    expected_placements = sorted(placements) if repository_url else []
    if sorted((link['data-repository-link'] for link in page.repository_links)) != expected_placements:
        errors.append(f'{relative}: incorrect conditional repository entries')
    for link in page.repository_links:
        if link.get('href') != repository_url or link.get('target') != '_blank' or (not {'noopener', 'noreferrer'} <= set(link.get('rel', '').split())):
            errors.append(f'{relative}: inconsistent repository URL or external-link attributes')

def mobile_menu(page, relative, errors):
    if page.duplicate_ids:
        errors.append(f'{relative}: duplicate IDs {page.duplicate_ids}')
    if len(page.menu_buttons) != 1:
        errors.append(f'{relative}: expected one mobile menu toggle')
    else:
        button = page.menu_buttons[0]
        panel = page.menu_panels.get(button.get('aria-controls'))
        if button.get('aria-expanded') != 'false' or not button.get('aria-label') or panel is None or ('hidden' not in panel):
            errors.append(f'{relative}: inaccessible initial mobile menu')

def basic_language(page, relative, english, errors):
    expected = 'en' if english else 'zh-CN'
    if page.lang != expected:
        errors.append(f'{relative}: language {page.lang}, expected {expected}')
    if len(page.headings) != 1:
        errors.append(f'{relative}: expected exactly one H1')
    if '/docs/' in '/' + relative and page.search_fields != 1:
        errors.append(f'{relative}: expected one documentation search field')

def language_pair(page, other_path, other_url, relative, errors):
    if not other_path.exists():
        errors.append(f'{relative}: missing language pair {other}')
    if page.switches != [other_url]:
        errors.append(f'{relative}: incorrect language switch {page.switches}')

def home_theme(page, prefix, relative, errors):
    if page.theme_options != ['true', 'false', 'false'] or page.theme_samples != 1:
        errors.append(f'{relative}: missing three-theme preview or incorrect default state')
    if prefix + '/docs/guides/manage-display-preferences/' not in page.links:
        errors.append(f'{relative}: missing localized theme guide link')
    if prefix + '/themes/' not in page.links:
        errors.append(f'{relative}: missing theme catalog entry')

def theme_catalog(page, prefix, relative, errors):
    for slug in ['ink', 'paper', 'slate']:
        if prefix + '/themes/' + slug + '/' not in page.links:
            errors.append(f'{relative}: missing theme detail link {slug}')

def theme_details(page, prefix, relative, errors):
    for guide in ['themes/create', 'guides/manage-display-preferences']:
        if prefix + '/docs/' + guide + '/' not in page.links:
            errors.append(f'{relative}: missing theme documentation link {guide}')

def theme_routes(page, route, prefix, relative, errors):
    if route == prefix + '/':
        home_theme(page, prefix, relative, errors)
    if route == prefix + '/themes/':
        theme_catalog(page, prefix, relative, errors)
    if route.startswith(prefix + '/themes/'):
        theme_details(page, prefix, relative, errors)

def navigation(page, route, prefix, relative, errors):
    expected_active = prefix + '/docs/' if route.startswith(prefix + '/docs/') else prefix + '/themes/' if route.startswith(prefix + '/themes/') else route
    expected_count = 1 if route == prefix + '/' else 2
    if page.current_navigation != [expected_active] * expected_count:
        errors.append(f'{relative}: incorrect active navigation {page.current_navigation}')

def heading_mapping(page, paired, relative, errors):
    expected_pairs = [list(pair) for pair in zip(page.article_heading_ids, paired.article_heading_ids)]
    if page.heading_pairs != expected_pairs or not expected_pairs:
        errors.append(f'{relative}: incomplete translated heading mapping')

def english_content(page, path, pages, relative, english, errors):
    if english and re.search('[\\u4e00-\\u9fff]', ''.join(page.text).replace('中文', '')):
        errors.append(f'{relative}: untranslated Chinese text')
    if english and DIST / 'en' / relative not in pages:
        errors.append(f'{relative}: missing legacy English redirect')

def local_target(path, url):
    target = DIST / unquote(url.path.lstrip('/')) if url.path.startswith('/') else path.parent / unquote(url.path)
    if not url.path:
        target = path
    if target.is_dir():
        target /= 'index.html'
    return target

def link_target(target, url, pages, relative, link, errors):
    if not target.exists():
        errors.append(f'{relative}: missing {link}')
    elif url.fragment and target in pages and (unquote(url.fragment) not in pages[target].ids):
        errors.append(f'{relative}: missing anchor {link}')

def link_language(page, url, english, relative, link, errors):
    if (english and url.path.startswith('/zh/docs/') or (not english and url.path.startswith('/docs/'))) and link not in page.switches:
        errors.append(f'{relative}: document link leaves its current language {link}')

def local_links(path, page, pages, relative, english, errors):
    references = 0
    for link in page.links:
        url = urlsplit(link)
        if url.scheme or url.netloc:
            continue
        references += 1
        target = local_target(path, url)
        link_target(target, url, pages, relative, link, errors)
        link_language(page, url, english, relative, link, errors)
    return references

def check_page(path, page, pages, repository, errors):
    relative = path.relative_to(DIST).as_posix()
    if relative.startswith('en/'):
        legacy_redirect(path, page, pages, relative, errors)
        return (0, 1, 0)
    route_key = relative.removeprefix('zh/')
    repository_links(page, route_key, repository, relative, errors)
    mobile_menu(page, relative, errors)
    if relative == '404.html':
        if page.current_navigation:
            errors.append('404.html: navigation falsely marks a current page')
        return (0, 0, 0)
    english = not relative.startswith('zh/')
    basic_language(page, relative, english, errors)
    other = 'zh/' + relative if english else relative.removeprefix('zh/')
    other_path = DIST / other
    other_url = '/' + other.removesuffix('index.html')
    language_pair(page, other_path, other_url, relative, errors)
    prefix = '' if english else '/zh'
    route = '/' + relative.removesuffix('index.html')
    theme_routes(page, route, prefix, relative, errors)
    navigation(page, route, prefix, relative, errors)
    translated_headings(path, page, pages, other_path, errors)
    english_content(page, path, pages, relative, english, errors)
    references = local_links(path, page, pages, relative, english, errors)
    return (not english, 0, references)

def translation(relative, source, errors):
    if relative.parts[0] == 'download':
        return
    translated = ROOT / 'src/content/zh' / relative
    if not translated.exists():
        errors.append(f'Missing Chinese document: {relative}')
        return
    override = ROOT / 'src/content/en' / relative
    original = (override if override.exists() else source).read_text()
    translation = translated.read_text()
    translation_integrity(relative, original, translation, errors)

def translations(errors):
    originals = {path.relative_to(ROOT.parent / 'site'): path for path in (ROOT.parent / 'site').glob('*/*.md')}
    originals.update({path.relative_to(ROOT / 'src/content/en'): path for path in (ROOT / 'src/content/en').glob('*/*.md')})
    for (relative, source) in originals.items():
        translation(relative, source, errors)
    translation_reviews(errors)

def search_entry(entry, pages, errors):
    url = urlsplit(entry['url'])
    target = DIST / unquote(url.path.lstrip('/')) / 'index.html'
    if target not in pages:
        errors.append(f"Search index target missing: {entry['url']}")
    elif url.fragment and unquote(url.fragment) not in pages[target].ids:
        errors.append(f"Search index anchor missing: {entry['url']}")
    if not entry['text'].strip():
        errors.append(f"Search index has empty content: {entry['url']}")
    if (entry['lang'] == 'zh') != url.path.startswith('/zh/'):
        errors.append(f"Search index language mismatch: {entry['url']}")
    if url.path.startswith('/en/'):
        errors.append(f"Search index uses legacy route: {entry['url']}")
    return url.path

def document_urls(pages):
    return {'/' + path.relative_to(DIST).as_posix().removesuffix('index.html') for path in pages if '/docs/' in '/' + path.relative_to(DIST).as_posix() and path.parent.name != 'docs' and (not path.relative_to(DIST).as_posix().startswith('en/'))}

def search_index(pages, errors):
    search_file = DIST / 'search-index.json'
    search_count = 0
    if not search_file.exists():
        errors.append('Missing bilingual search index')
    else:
        search_entries = json.loads(search_file.read_text())
        indexed_documents = set()
        for entry in search_entries:
            indexed_documents.add(search_entry(entry, pages, errors))
            search_count += 1
        expected_documents = document_urls(pages)
        if indexed_documents != expected_documents:
            errors.append('Search index does not cover exactly all translated documents')
        print(f'Search index: {len(indexed_documents)} documents; {search_count} sections; anchors verified')

def translated_headings(path, page, pages, other_path, errors):
    relative = path.relative_to(DIST).as_posix()
    route = '/' + relative.removesuffix('index.html')
    if '/docs/' in route and path.parent.name != 'docs' and (not path.relative_to(DIST).as_posix().startswith('en/')) and (other_path in pages):
        paired = pages[other_path]
        heading_mapping(page, paired, relative, errors)

def translation_integrity(relative, original, translation, errors):
    pattern = '(?ms)((`{3,})[^\\n]*\\n.*?^\\2[ \\t]*$)'
    original_code = [match[0] for match in re.findall(pattern, original)]
    translated_code = [match[0] for match in re.findall(pattern, translation)]
    if original_code != translated_code:
        errors.append(f'{relative}: code examples changed during translation')
    english_body = re.sub(pattern, '', original)
    chinese_body = re.sub(pattern, '', translation)
    headings = '^#{1,6} '
    if len(re.findall(headings, english_body, re.M)) != len(re.findall(headings, chinese_body, re.M)):
        errors.append(f'{relative}: document section count differs')
    links = '\\]\\(([^)]+)\\)'
    if set(re.findall(links, english_body)) != set(re.findall(links, chinese_body)):
        errors.append(f'{relative}: document reference links differ')
    if not re.search('^# .*?[\\u4e00-\\u9fff]', translation, re.M):
        errors.append(f'{relative}: missing Chinese document title')

def translation_review_entry(entry, errors):
    sources = [(ROOT.parent / entry['english_source'], entry['english_sha256']), (ROOT / entry['chinese_source'], entry['chinese_sha256'])]
    if 'upstream_source' in entry:
        sources.append((ROOT.parent / entry['upstream_source'], entry['upstream_sha256']))
    for (source, expected_hash) in sources:
        if not source.exists() or hashlib.sha256(source.read_bytes()).hexdigest() != expected_hash:
            errors.append(f"{entry['slug']}: translation review manifest is stale")

def translation_reviews(errors):
    manifest = json.loads((ROOT / 'docs-translation-manifest.json').read_text())
    for entry in manifest['documents']:
        translation_review_entry(entry, errors)

def check():
    pages = {path: Page(path) for path in DIST.rglob('*.html')}
    errors = []
    references = 0
    pairs = 0
    redirects = 0
    repository = repository_url()
    required_routes(pages, errors)
    for (path, page) in pages.items():
        (page_pairs, page_redirects, page_references) = check_page(path, page, pages, repository, errors)
        pairs += page_pairs
        redirects += page_redirects
        references += page_references
    translations(errors)
    search_index(pages, errors)
    print(f'{len(pages)} pages; {pairs} language pairs; {references} local references; {len(errors)} errors')
    print(f'{redirects} legacy English redirects; English root /; Chinese /zh/')
    for error in errors[:30]:
        print(error)
    return bool(errors)
if __name__ == '__main__':
    raise SystemExit(check())
