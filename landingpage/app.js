'use strict';
const $ = (selector, parent = document) => parent.querySelector(selector);
const $$ = (selector, parent = document) => [...parent.querySelectorAll(selector)];
const mediaDialog = $('#media-dialog');
const mediaContent = $('#media-content');
const contactDialog = $('#contact-dialog');
const contactForm = $('#contact-form');
const contactButton = $('button[type="submit"]', contactForm);
const contactHeading = $('#contact-heading');
const contactDescription = $('#contact-description');
const contactError = $('.form-error', contactForm);
const confirmation = $('#contact-confirmation');
const confirmationText = $('#contact-response');
const brochureLink = $('#contact-brochure');
const storySection = $('#story');
const contactPromptKey = 'elara-contact-prompt-seen';

const contactActions = {
  contact: {
    interest: 'General enquiry',
    heading: 'Speak to our team',
    description: 'Leave your name and mobile number and we’ll call you about ELARA.',
    button: 'Request a callback',
    response: 'Thank you. The ELARA team will call you about your enquiry.',
  },
  pricing: {
    interest: 'Price & availability',
    heading: 'Pricing & availability',
    description: 'Share your details and the sales team will call about prices and available villas.',
    button: 'Request pricing',
    response: 'Thank you. The ELARA team will call about current prices and availability.',
  },
  brochure: {
    interest: 'Request brochure',
    heading: 'The ELARA brochure',
    description: 'Leave your details to download the ELARA brochure.',
    button: 'Get the brochure',
    response: 'Thank you. Your ELARA brochure is ready to download.',
    document: 'brochure',
  },
};

let activeEnquiry = { action: contactActions.contact, source: 'Landing page contact' };

function clearContactError(event) {
  const field = event.target;
  if (typeof field.setCustomValidity === 'function') {
    field.setCustomValidity('');
    field.removeAttribute('aria-invalid');
    contactError.textContent = '';
  }
}

function reopenContactForm() {
  if (!confirmation.hidden) contactForm.reset();
  confirmation.hidden = true;
  contactForm.hidden = false;
  contactDescription.hidden = false;
  contactDialog.setAttribute('aria-describedby', 'contact-description');
  brochureLink.hidden = true;
  brochureLink.removeAttribute('href');
  for (const field of contactForm.elements) {
    field.setCustomValidity?.('');
    field.removeAttribute('aria-invalid');
  }
  contactError.textContent = '';
}

function openContact(kind, source) {
  if (contactDialog.open) return;
  const action = contactActions[kind];
  if (!contactButton.disabled || activeEnquiry.action !== action || activeEnquiry.source !== source) {
    reopenContactForm();
    activeEnquiry = { action, source };
    contactHeading.textContent = action.heading;
    contactDescription.textContent = action.description;
    $('span', contactButton).textContent = contactButton.disabled ? 'Please wait…' : action.button;
  }
  contactDialog.showModal();
  contactHeading.focus({ preventScroll: true });
  window.removeEventListener('scroll', checkContactPrompt);
  try {
    sessionStorage.setItem(contactPromptKey, 'yes');
  } catch {
    // The removed listener also limits the prompt when session storage is unavailable.
  }
}

function hasPassedStory() {
  return storySection.getBoundingClientRect().bottom <= 0;
}

let wasPastStory = hasPassedStory();
function checkContactPrompt() {
  const pastStory = hasPassedStory();
  const justPassedStory = pastStory && !wasPastStory;
  wasPastStory = pastStory;
  if (justPassedStory && !$('dialog[open]')) {
    openContact('contact', 'After The Morning');
  }
}

let promptSeen = false;
try {
  promptSeen = sessionStorage.getItem(contactPromptKey) === 'yes';
} catch {
  // Keep the prompt available for this page when session storage is unavailable.
}
if (!promptSeen) {
  window.addEventListener('pageshow', () => { wasPastStory = hasPassedStory(); }, { once: true });
  window.addEventListener('scroll', checkContactPrompt, { passive: true });
}

contactForm.addEventListener('input', clearContactError);
contactForm.addEventListener('change', clearContactError);
$('#contact-reset').addEventListener('click', () => {
  reopenContactForm();
  $('#contact-name').focus();
});

contactForm.addEventListener('submit', async event => {
  event.preventDefault();
  if (contactButton.disabled) return;
  const phoneField = $('#contact-phone');
  const phone = phoneField.value.trim();
  const digits = phone.replace(/\D/g, '');
  if (!/^\+?[\d\s().-]+$/.test(phone) || digits.length < 10 || digits.length > 15) {
    phoneField.setCustomValidity('Enter a valid mobile number with 10–15 digits.');
    phoneField.reportValidity();
    return;
  }

  const enquiry = activeEnquiry;
  const { action, source } = enquiry;
  const values = Object.fromEntries(new FormData(contactForm));
  if (action.document) values.document = action.document;
  values.interest = action.interest;
  values.phone = phone;
  values.consent = contactForm.elements.consent.checked;
  values.source = source;
  contactButton.disabled = true;
  contactForm.setAttribute('aria-busy', 'true');
  $('span', contactButton).textContent = 'Sending…';
  contactError.textContent = '';

  try {
    const response = await fetch(contactForm.action, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });
    const result = await response.json();
    if (activeEnquiry !== enquiry) return;
    if (!response.ok) {
      for (const [name, message] of Object.entries(result.fields || {})) {
        const field = contactForm.elements.namedItem(name);
        if (!field?.setCustomValidity) continue;
        field.setCustomValidity(message);
        field.setAttribute('aria-invalid', 'true');
      }
      contactError.textContent = Object.values(result.fields || {}).join(' ') || result.error || 'We couldn’t send your enquiry. Please try again.';
      if (contactDialog.open && contactForm.reportValidity()) contactError.focus();
      return;
    }

    const brochure = result.downloads?.find(download => download.document === 'brochure');
    if (brochure) {
      brochureLink.href = brochure.url;
      brochureLink.hidden = false;
    }
    confirmationText.textContent = action.document && !brochure
      ? 'Thank you. Your enquiry was received. The ELARA team will follow up with the brochure.'
      : action.response;
    contactForm.hidden = true;
    contactDescription.hidden = true;
    contactDialog.removeAttribute('aria-describedby');
    confirmation.hidden = false;
    if (contactDialog.open) confirmationText.focus({ preventScroll: true });
  } catch {
    if (activeEnquiry === enquiry) {
      contactError.textContent = 'We couldn’t reach the enquiry service. Please try again.';
      if (contactDialog.open) contactError.focus();
    }
  } finally {
    contactButton.disabled = false;
    contactForm.removeAttribute('aria-busy');
    $('span', contactButton).textContent = activeEnquiry.action.button;
  }
});

document.addEventListener('click', event => {
  const contactTrigger = event.target.closest('[data-contact]');
  if (contactTrigger) openContact(contactTrigger.dataset.contact, contactTrigger.dataset.source);

  const closeTrigger = event.target.closest('[data-close]');
  if (closeTrigger) closeTrigger.closest('dialog').close();
  if (event.target.closest('[data-privacy]')) $('#privacy-dialog').showModal();

  const filmLink = event.target.closest('[data-film]');
  if (filmLink && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) {
    event.preventDefault();
    showFilm(filmLink);
  }

  const galleryTrigger = event.target.closest('[data-gallery]');
  if (galleryTrigger) showImage('/assets/villa-' + galleryTrigger.dataset.gallery + '.webp', 'ELARA · ' + (galleryTrigger.dataset.gallery === 'day' ? 'The daylight perspective' : 'The evening perspective') + ' · Artist’s impression');
  if (event.target.closest('[data-map]')) showImage('/assets/location-map.webp', 'ELARA project location reference · Confirm the exact site pin with the sales team.', true);
});

function showFilm(link) {
  const video = document.createElement('video');
  video.className = 'film-video';
  video.controls = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.poster = $('img', link).src;
  video.src = link.href;
  video.setAttribute('aria-label', link.dataset.film);
  const caption = document.createElement('p');
  caption.className = 'media-caption';
  caption.textContent = link.dataset.film + ' · ' + link.dataset.filmCaption;
  video.addEventListener('error', () => {
    const retry = document.createElement('a');
    retry.href = link.href;
    retry.textContent = 'Open the video directly';
    caption.replaceChildren('This video couldn’t play. ', retry);
  }, { once: true });
  mediaDialog.classList.toggle('media-dialog--portrait', link.hasAttribute('data-film-portrait'));
  mediaDialog.setAttribute('aria-label', link.dataset.film);
  mediaContent.replaceChildren(video, caption);
  mediaDialog.showModal();
  video.play().catch(() => {});
}

function showImage(source, caption, isMap = false) {
  mediaDialog.setAttribute('aria-label', 'ELARA project image viewer');
  mediaContent.replaceChildren();
  const image = document.createElement('img');
  image.src = source; image.alt = caption;
  if (isMap) image.className = 'map-lightbox';
  const text = document.createElement('p');
  text.className = 'media-caption'; text.textContent = caption;
  mediaContent.append(image, text);
  mediaDialog.showModal();
}

$$('dialog').forEach(dialog => {
  dialog.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });
});
mediaDialog.addEventListener('close', () => {
  if (mediaDialog.open) return;
  const video = $('video', mediaContent);
  if (video) {
    video.pause();
    video.removeAttribute('src');
    video.load();
  }
  mediaDialog.classList.remove('media-dialog--portrait');
  mediaContent.replaceChildren();
});

$$('[data-scene]').forEach(button => button.addEventListener('click', () => {
  $('#hero-image').src = `/assets/villa-${button.dataset.scene}.webp`;
  $('#hero-image').alt = button.dataset.scene === 'day' ? 'ELARA villa with a sculpted cream facade, sweeping curves and planted terrace' : 'ELARA villa at dusk, with warm architectural lighting along its sculpted facade';
  $('.hero-number').firstChild.textContent = button.dataset.scene === 'day' ? '01 ' : '02 ';
  $$('[data-scene]').forEach(item => { const active = item === button; item.classList.toggle('active', active); item.setAttribute('aria-pressed', String(active)); });
}));
const menuButton = $('.menu-button');
const mobileNav = $('#mobile-nav');
function setMobileMenu(open) {
  menuButton.setAttribute('aria-expanded', String(open));
  menuButton.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  mobileNav.hidden = !open;
}
menuButton.addEventListener('click', () => setMobileMenu(mobileNav.hidden));
$$('a, button', mobileNav).forEach(item => item.addEventListener('click', () => {
  setMobileMenu(false);
  if (item.hasAttribute('data-contact')) menuButton.focus({ preventScroll: true });
}));
$('#year').textContent = String(new Date().getFullYear());
