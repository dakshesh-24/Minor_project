const cheerio = require('cheerio');
const { countSyllables } = require('./parsers');

// ── Main Analysis function ──────────────────────────────────────────────────
function analyzeHTML(html, targetUrl, targetKeyword) {
  const $ = cheerio.load(html);
  const issues = [];
  const suggestions = [];
  let score = 0;
  let parsedUrl;
  try { parsedUrl = new URL(targetUrl); } catch { parsedUrl = { origin: '', protocol: 'http:' }; }

  // 1. Title Tag (15)
  const title = $('title').first().text().trim();
  let titleScore = 0;
  if (!title) { issues.push('Missing <title> tag.'); suggestions.push('Add a descriptive <title> tag.'); }
  else {
    titleScore += 7;
    if (title.length >= 30 && title.length <= 60) titleScore += 8;
    else if (title.length < 30) { issues.push(`Title too short (${title.length} chars).`); suggestions.push('Expand title to 30-60 chars.'); titleScore += 3; }
    else { issues.push(`Title too long (${title.length} chars).`); suggestions.push('Shorten title to under 60 chars.'); titleScore += 3; }
  }

  // 2. Meta Description (15)
  const metaDesc = $('meta[name="description"]').attr('content')?.trim() || '';
  let metaScore = 0;
  if (!metaDesc) { issues.push('Missing meta description.'); suggestions.push('Write a 120-160 char meta description.'); }
  else {
    metaScore += 7;
    if (metaDesc.length >= 120 && metaDesc.length <= 160) metaScore += 8;
    else if (metaDesc.length < 120) { issues.push(`Meta desc too short (${metaDesc.length} chars).`); suggestions.push('Expand meta desc to 120-160 chars.'); metaScore += 3; }
    else { issues.push(`Meta desc too long (${metaDesc.length} chars).`); suggestions.push('Trim meta desc to 160 chars.'); metaScore += 3; }
  }

  // 3. Headings (15)
  const h1Count = $('h1').length;
  let headingScore = 0;
  if (h1Count === 0) { issues.push('No <h1> tag found.'); suggestions.push('Add exactly one <h1> tag.'); }
  else if (h1Count === 1) headingScore += 8;
  else { issues.push(`Multiple <h1> tags found (${h1Count}).`); suggestions.push('Use exactly one <h1>.'); headingScore += 4; }

  const headings = [];
  const headingLevels = [];
  $('h1, h2, h3, h4, h5, h6').each((_, el) => {
    const level = parseInt(el.tagName[1], 10);
    headingLevels.push(level);
    headings.push({ level, text: $(el).text().replace(/\s+/g, ' ').trim() });
  });

  let hierarchyOk = true;
  for (let i = 1; i < headingLevels.length; i++) {
    if (headingLevels[i] - headingLevels[i - 1] > 1) { hierarchyOk = false; break; }
  }
  if (hierarchyOk && headingLevels.length > 0) headingScore += 7;
  else if (headingLevels.length > 0) { issues.push('Heading hierarchy skipped layers (e.g. H1 to H3).'); suggestions.push('Fix heading order: H1 > H2 > H3.'); headingScore += 3; }

  // 4. Images (10)
  const images = $('img');
  let missingAlt = 0;
  images.each((_, img) => { const alt = $(img).attr('alt'); if (alt === undefined || alt.trim() === '') missingAlt++; });
  let imgScore = 10;
  if (images.length > 0 && missingAlt > 0) {
    imgScore = Math.round(10 * ((images.length - missingAlt) / images.length));
    issues.push(`${missingAlt} out of ${images.length} images missing alt text.`);
    suggestions.push('Add alt text to all images for accessibility & SEO.');
  }

  // 5. Links (10)
  let internalLinks = 0, externalLinks = 0;
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    if (!href || href.startsWith('#') || href.startsWith('javascript:')) return;
    try {
      const u = new URL(href, targetUrl);
      if (u.origin === parsedUrl.origin) internalLinks++; else externalLinks++;
    } catch { internalLinks++; }
  });
  let linkScore = 0;
  if (internalLinks >= 3) linkScore += 5; else if (internalLinks >= 1) linkScore += 3; else { issues.push('No internal links.'); suggestions.push('Add internal links.'); }
  if (externalLinks >= 1) linkScore += 5; else { issues.push('No external links.'); suggestions.push('Link to authoritative external sites.'); linkScore += 2; }

  // 6. Technical (15)
  let techScore = 0;
  
  if ($('link[rel="canonical"]').attr('href')) techScore += 3;
  else { issues.push('Missing canonical tag.'); suggestions.push('Add <link rel="canonical">.'); }
  
  if ($('meta[name="robots"]').attr('content')) techScore += 3;
  else { issues.push('Missing robots meta tag.'); suggestions.push('Add <meta name="robots" content="index, follow">.'); }
  
  if ($('meta[name="viewport"]').attr('content')) techScore += 4;
  else { issues.push('Missing viewport tag.'); suggestions.push('Add mobile viewport meta tag.'); }

  const isHttps = parsedUrl.protocol === 'https:';
  if (isHttps) techScore += 3;
  else { issues.push('URL is not using HTTPS.'); suggestions.push('Secure your site with an SSL certificate and force HTTPS.'); }

  const lang = $('html').attr('lang');
  if (lang) techScore += 2;
  else { issues.push('Missing language attribute on <html>.'); suggestions.push('Add lang attribute, e.g., <html lang="en">.'); }

  // 7. Content & Readability (20)
  const bodyText = $('body').text().replace(/\s+/g, ' ').trim();
  const words = bodyText.split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  let contentScore = 0;
  if (wordCount >= 300) contentScore += 12;
  else if (wordCount >= 100) { contentScore += 7; issues.push(`Low word count (${wordCount}).`); suggestions.push('Aim for 300+ words.'); }
  else { contentScore += 2; issues.push(`Very low word count (${wordCount}).`); suggestions.push('Expand page content significantly.'); }

  // Readability
  const sentencesCount = Math.max(1, (bodyText.match(/[^.!?]+[.!?]+/g) || []).length);
  const syllablesCount = words.reduce((acc, w) => acc + countSyllables(w), 0);
  const fleschKincaid = wordCount > 0 ? (0.39 * (wordCount / sentencesCount)) + (11.8 * (syllablesCount / wordCount)) - 15.59 : 0;
  const readabilityGrade = Math.max(0, Math.round(fleschKincaid * 10) / 10);
  const avgSentenceLength = sentencesCount > 0 ? Math.round((wordCount / sentencesCount) * 10) / 10 : 0;
  
  // Sentence & Paragraph Quality
  const paragraphs = bodyText.split(/\n\n+/).filter(p => p.trim().length > 20);
  let longParagraphCount = 0;
  paragraphs.forEach(para => {
    const paraWords = para.split(/\s+/).length;
    if (paraWords > 150) longParagraphCount++;
  });
  if (longParagraphCount > 0) { 
    suggestions.push(`${longParagraphCount} paragraph(s) exceed 150 words. Break them into smaller chunks for better readability.`); 
  }
  
  // Determine readability level
  let readabilityLevel = 'Hard';
  if (readabilityGrade <= 8) readabilityLevel = 'Easy';
  else if (readabilityGrade <= 12) readabilityLevel = 'Medium';
  else if (readabilityGrade <= 14) readabilityLevel = 'Hard';
  else readabilityLevel = 'Very Hard';

  // Keywords
  const stopWords = new Set(['the','a','an','and','or','but','in','on','at','to','for','of','is','it','that','this','was','are','be','has','had','have','not','with','you','he','she','they','we','from','by','as','do','if','my','your','can','will','all','no','so','up','out','its','our','just','than','more','also','into','over','such','after','about','between','back','there','i','me','him','her','them','us','what','which','who','how','from']);
  const freq = {};
  words.forEach(w => {
    const lw = w.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (lw.length > 2 && !stopWords.has(lw)) freq[lw] = (freq[lw] || 0) + 1;
  });
  const topKeywords = Object.entries(freq).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([w,c])=>({word:w,count:c,density:((c/Math.max(1,wordCount))*100).toFixed(2)+'%'}));
  
  // Keyword Stuffing Check (naturalness)
  let keywordNaturalness = 'Natural';
  let hasKeywordStuffing = false;
  if (topKeywords.length > 0) {
    const topDensity = parseFloat(topKeywords[0].density);
    if (topDensity > 5) { keywordNaturalness = 'Suspicious'; hasKeywordStuffing = true; issues.push(`Top keyword density is ${topKeywords[0].density} (very high). Reduce repetition for natural content.`); }
    else if (topDensity > 3) { keywordNaturalness = 'Moderate'; suggestions.push(`Top keyword density is ${topKeywords[0].density}. Consider varying word choice.`); }
    else keywordNaturalness = 'Natural';
    contentScore += 8;
  } else { issues.push('No meaningful keywords extracted.'); suggestions.push('Write content using target keywords.'); }

  // 8. Open Graph & Twitter Cards
  const social = { ogTitle: '', ogDesc: '', ogImage: '', twCard: '', twTitle: '', twDesc: '', twImage: '' };
  $('meta[property^="og:"], meta[name^="twitter:"]').each((_, el) => {
    const p = $(el).attr('property') || $(el).attr('name');
    const c = $(el).attr('content');
    if (!c) return;
    if (p === 'og:title') social.ogTitle = c;
    if (p === 'og:description') social.ogDesc = c;
    if (p === 'og:image' || p === 'og:image:url' || p === 'og:image:secure_url') { if (!social.ogImage) social.ogImage = c; }
    if (p === 'twitter:card') social.twCard = c;
    if (p === 'twitter:title') social.twTitle = c;
    if (p === 'twitter:description') social.twDesc = c;
    if (p === 'twitter:image' || p === 'twitter:image:src') { if (!social.twImage) social.twImage = c; }
  });

  // 9. Schema.org / JSON-LD
  const jsonLd = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    try { jsonLd.push(JSON.parse($(el).html())); } catch { /* ignore parse error */ }
  });
  const hasMicrodata = $('[itemtype]').length > 0;

  // 10. Page Size & Text Ratio
  const htmlLength = Buffer.byteLength(html, 'utf8');
  const pageSizeKB = (htmlLength / 1024).toFixed(1);
  const textLength = Buffer.byteLength(bodyText, 'utf8');
  const textToHtmlRatio = htmlLength > 0 ? ((textLength / htmlLength) * 100).toFixed(2) : 0;

  if (textToHtmlRatio < 10 && words.length > 50) {
    suggestions.push(`Text-to-HTML ratio is very low (${textToHtmlRatio}%). Consider reducing bloated code, inline styles, or heavy scripts.`);
  }

  // 11. URL Quality
  let urlClean = true;
  if (targetUrl.length > 100) { issues.push('URL is very long (>100 chars).'); urlClean = false; }
  if ((targetUrl.match(/[?&_=#%]/g) || []).length > 3) { suggestions.push('URL contains many parameters or special chars. Consider clean URLs.'); urlClean = false; }

  // 12. Favicon
  const favicon = $('link[rel*="icon"]').attr('href') || null;

  // 12.5 Keyword Presence Check
  let keywordScore = 0;
  const keywordAnalysis = { keyword: targetKeyword || null, inTitle: false, inH1: false, inContent: false, density: '0.0%', frequency: 0 };
  
  if (targetKeyword && targetKeyword.trim().length > 0) {
    const keywordLower = targetKeyword.trim().toLowerCase();
    const normalizedKeyword = keywordLower.replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const countPattern = new RegExp(`\\b${normalizedKeyword.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'gi');
    const first100Pattern = new RegExp(`\\b${normalizedKeyword.replace(/[-/\\^$*+?.()|[\]{}]/g, '\\$&')}\\b`, 'i');
    const titleLower = (title || '').toLowerCase();
    const h1Text = $('h1').first().text().toLowerCase();
    const normalizedWords = words.map(w => w.toLowerCase().replace(/[^a-z0-9]/g, '')).filter(Boolean);
    const first100Words = normalizedWords.slice(0, 100);
    const first100Text = first100Words.join(' ');
    const keywordCount = (bodyText.toLowerCase().match(countPattern) || []).length;
    const density = wordCount > 0 ? ((keywordCount / wordCount) * 100).toFixed(1) + '%' : '0.0%';

    keywordAnalysis.frequency = keywordCount;
    keywordAnalysis.density = density;

    if (titleLower.includes(keywordLower)) { keywordAnalysis.inTitle = true; keywordScore += 5; }
    else { issues.push(`Target keyword "${targetKeyword}" missing in title.`); suggestions.push(`Include target keyword "${targetKeyword}" in title for better SEO.`); }

    if (h1Text.includes(keywordLower)) { keywordAnalysis.inH1 = true; keywordScore += 5; }
    else { issues.push(`Target keyword "${targetKeyword}" missing in H1.`); suggestions.push(`Use target keyword "${targetKeyword}" in H1 heading.`); }

    if (first100Pattern.test(first100Text)) { keywordAnalysis.inContent = true; keywordScore += 5; }
    else { issues.push(`Target keyword "${targetKeyword}" missing in the first 100 words.`); suggestions.push(`Place the target keyword "${targetKeyword}" within the first 100 words of your content.`); }
  }

  // 13. Deprecated Tags & Inline Styles/Scripts
  const deprecatedTags = ['center', 'font', 'strike', 's', 'u', 'dir', 'applet', 'marquee', 'blink'];
  const foundDeprecated = [];
  deprecatedTags.forEach(tag => { if ($(tag).length > 0) foundDeprecated.push(`<${tag}>`); });
  if (foundDeprecated.length > 0) {
    issues.push(`Deprecated HTML tags found: ${foundDeprecated.join(', ')}.`);
    suggestions.push('Remove legacy HTML tags and use CSS for styling instead.');
  }

  const inlineStyles = $('[style]').length;
  if (inlineStyles > 20) {
    suggestions.push(`Found ${inlineStyles} elements with inline styles. Move styles to external CSS files to reduce page bloat and improve caching.`);
  }

  // 14. Social Media Profiles
  const socialDomains = ['facebook.com','twitter.com','x.com','linkedin.com','instagram.com','youtube.com','tiktok.com','github.com'];
  const socialLinksOut = [];
  $('a[href]').each((_, a) => {
    const href = $(a).attr('href');
    if (href) {
      socialDomains.forEach(domain => {
        if (href.includes(domain) && !socialLinksOut.includes(href)) socialLinksOut.push(href);
      });
    }
  });

  score = titleScore + metaScore + headingScore + imgScore + linkScore + techScore + contentScore + keywordScore;
  score = Math.max(0, Math.min(100, score));

  const contentAnalysis = {
    wordCount,
    sentenceCount: sentencesCount,
    avgSentenceLength,
    readabilityGrade,
    readabilityLevel,
    paragraphCount: paragraphs.length,
    longParagraphs: longParagraphCount,
    keywordNaturalness,
    topKeywords
  };

  return {
    score, title: title || null, metaDescription: metaDesc || null,
    wordCount, h1Count, headingHierarchy: hierarchyOk, headingsTree: headings,
    totalImages: images.length, missingAltImages: missingAlt,
    internalLinks, externalLinks,
    hasCanonical: !!$('link[rel="canonical"]').attr('href'),
    hasRobotsMeta: !!$('meta[name="robots"]').attr('content'),
    hasViewport: !!$('meta[name="viewport"]').attr('content'),
    isHttps, hasLang: !!lang, langAttr: lang || null,
    readabilityGrade, sentencesCount, syllablesCount,
    topKeywords,
    social, jsonLd, hasMicrodata,
    pageSizeKB, textToHtmlRatio, urlClean,
    inlineStyles, foundDeprecated, socialLinksOut,
    hasFavicon: !!favicon,
    keywordAnalysis,
    contentAnalysis,
    issues, suggestions,
    breakdown: { title: titleScore, metaDescription: metaScore, headings: headingScore, images: imgScore, links: linkScore, technical: techScore, content: contentScore, keyword: keywordScore }
  };
}

function extractKeywordDensity(html, targetUrl, targetKeyword) {
  const result = analyzeHTML(html, targetUrl, targetKeyword);
  return {
    url: targetUrl,
    keyword: targetKeyword || null,
    wordCount: result.wordCount,
    topKeywords: result.topKeywords,
    keywordAnalysis: result.keywordAnalysis,
    contentAnalysis: result.contentAnalysis,
    readabilityGrade: result.readabilityGrade,
    headingsTree: result.headingsTree,
    issues: result.issues.filter(issue => issue.toLowerCase().includes('keyword') || issue.toLowerCase().includes('word count')),
    suggestions: result.suggestions.filter(suggestion => suggestion.toLowerCase().includes('keyword') || suggestion.toLowerCase().includes('content'))
  };
}

module.exports = { analyzeHTML, extractKeywordDensity };
