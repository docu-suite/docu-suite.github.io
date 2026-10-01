const base = import.meta.env.BASE_URL.replace(/\/$/, '');

function followAnalysisLink() {
  if (location.hash === '#try-docu') {
    location.replace(`${base}/analysis/${location.search}`);
  } else if (/^#(?:case-[a-z0-9-]+|analysis|panel-(?:pcode|source|evidence))$/.test(location.hash)) {
    location.replace(`${base}/examples/${location.search}${location.hash}`);
  }
}

followAnalysisLink();
window.addEventListener('hashchange', followAnalysisLink);
