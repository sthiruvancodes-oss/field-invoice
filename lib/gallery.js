function getPreviewImages(invoiceId, clientName) {
  const seed = invoiceId.replace(/-/g, "").slice(0, 10);
  const labels = ["First look", "Ceremony", "Portraits", "Reception", "Details", "Dance floor"];

  return labels.map((label, i) => ({
    id: i + 1,
    label,
    url: `https://picsum.photos/seed/${seed}${i}/800/600`,
  }));
}

function galleryPath(invoiceId) {
  return `/gallery.html?id=${invoiceId}`;
}

function galleryUrl(invoiceId, baseUrl = "") {
  return `${baseUrl}${galleryPath(invoiceId)}`;
}

function isUnlocked(status) {
  return status === "paid";
}

module.exports = { getPreviewImages, galleryPath, galleryUrl, isUnlocked };
