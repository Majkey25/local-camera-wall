try {
  await import('/app.js');
} catch {
  location.replace('/load-error');
}
