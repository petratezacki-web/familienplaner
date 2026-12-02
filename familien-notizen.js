(function () {
  "use strict";

  const storageKey = "familienplanerFamilienNotizenV1";
  const familyKey = "familieMitglieder";
  const preferencesKey = "familienSprachEinstellungenV1";
  const view = document.getElementById("familienNotizenAnsicht");
  const card = document.getElementById("familienNotizenButton");
  const form = document.getElementById("familienNotizForm");
  const list = document.getElementById("familienNotizenListe");
  const message = document.getElementById("familienNotizenMeldung");
  const authorInput = document.getElementById("familienNotizAutor");
  const authorOptions = document.getElementById("familienNotizMitglieder");
  const addButton = document.getElementById("familienNotizHinzufuegen");
  const colorValues = {
    pink: "#F4DDE3",
    sage: "#DFE8DC",
    cream: "#F5F3E9",
    lavender: "#E9E0F0",
    blue: "#DDEAF5"
  };
  let stateCanBeSaved = true;
  let state = loadState();
  let editingId = null;
  let formStartValues = null;
  let messageKey = "";

  function t(text) {
    return window.familienplanerI18n
      ? window.familienplanerI18n.t(text)
      : text;
  }

  function newId() {
    if (window.crypto && typeof window.crypto.randomUUID === "function") {
      return window.crypto.randomUUID();
    }
    return Date.now().toString(36) + Math.random().toString(36).slice(2);
  }

  function timestamp() {
    return new Date().toISOString();
  }

  function blankState() {
    return {
      version: 1,
      family_id: null,
      user_id: null,
      notes: [],
      updated_at: timestamp()
    };
  }

  function setMessage(key) {
    messageKey = key || "";
    message.hidden = !messageKey;
    message.textContent = messageKey ? t(messageKey) : "";
  }

  function loadState() {
    stateCanBeSaved = true;
    try {
      const raw = localStorage.getItem(storageKey);
      if (!raw) return blankState();
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed) ||
          parsed.version !== 1 || !Array.isArray(parsed.notes)) {
        throw new Error("Stored family notes have an unsupported format.");
      }
      parsed.notes.forEach(function (note) {
        if (!note || typeof note !== "object" || Array.isArray(note) ||
            typeof note.id !== "string" || typeof note.title !== "string" ||
            typeof note.body !== "string" ||
            typeof note.author_name !== "string") {
          throw new Error("A stored family note has an invalid format.");
        }
      });
      return {
        ...blankState(),
        ...parsed,
        notes: parsed.notes
      };
    } catch (error) {
      stateCanBeSaved = false;
      console.error("Family notes could not be read.", error);
      return blankState();
    }
  }

  function persist(nextState) {
    if (!stateCanBeSaved) {
      setMessage("Notizen konnten nicht geladen werden.");
      return false;
    }
    const savedState = { ...nextState, updated_at: timestamp() };
    try {
      localStorage.setItem(storageKey, JSON.stringify(savedState));
      state = savedState;
      return true;
    } catch (error) {
      console.error("Family notes could not be saved.", error);
      setMessage("Notizen konnten nicht gespeichert werden.");
      return false;
    }
  }

  function familyMembers() {
    try {
      const members = JSON.parse(localStorage.getItem(familyKey) || "[]");
      return Array.isArray(members)
        ? members.filter(function (member) {
          return member && typeof member.name === "string" &&
            member.name.trim();
        })
        : [];
    } catch (error) {
      console.error("Family members could not be read for notes.", error);
      return [];
    }
  }

  function activeMember(members) {
    try {
      const preferences = JSON.parse(
        localStorage.getItem(preferencesKey) || "{}"
      );
      return members.find(function (member) {
        return preferences.activeMemberId &&
          member.id === preferences.activeMemberId;
      }) || null;
    } catch (error) {
      console.error("The active family member could not be read.", error);
      return null;
    }
  }

  function refreshAuthorOptions() {
    authorOptions.replaceChildren();
    familyMembers().forEach(function (member) {
      const option = document.createElement("option");
      option.value = member.name.trim();
      option.dataset.i18nIgnore = "";
      authorOptions.appendChild(option);
    });
  }

  function currentFormValues() {
    return {
      title: document.getElementById("familienNotizTitel").value,
      body: document.getElementById("familienNotizText").value,
      author: authorInput.value,
      color: form.querySelector("input[name='color']:checked").value,
      important: document.getElementById("familienNotizWichtig").checked
    };
  }

  function hasFormChanges() {
    if (!formStartValues) return false;
    return JSON.stringify(currentFormValues()) !==
      JSON.stringify(formStartValues);
  }

  function closeForm() {
    form.reset();
    form.hidden = true;
    addButton.hidden = false;
    editingId = null;
    formStartValues = null;
  }

  function openForm(note) {
    form.reset();
    refreshAuthorOptions();
    editingId = note ? note.id : null;
    document.getElementById("familienNotizFormTitel").textContent =
      t(note ? "Notiz bearbeiten" : "Neue Notiz");

    if (note) {
      document.getElementById("familienNotizTitel").value = note.title;
      document.getElementById("familienNotizText").value = note.body;
      authorInput.value = note.author_name;
      const radio = form.querySelector(
        "input[name='color'][value='" +
        (colorValues[note.color] ? note.color : "cream") + "']"
      );
      if (radio) radio.checked = true;
      document.getElementById("familienNotizWichtig").checked =
        Boolean(note.important);
    } else {
      const member = activeMember(familyMembers());
      authorInput.value = member ? member.name : "";
    }

    formStartValues = currentFormValues();
    form.hidden = false;
    addButton.hidden = true;
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
    document.getElementById("familienNotizTitel").focus();
  }

  function formatDate(value) {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "";
    const locale = window.familienplanerI18n
      ? window.familienplanerI18n.locale()
      : "de-DE";
    return date.toLocaleDateString(locale, {
      day: "numeric",
      month: "short",
      year: "numeric"
    });
  }

  function addText(parent, tag, className, value, ignoreTranslation) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    element.textContent = value;
    if (ignoreTranslation) element.dataset.i18nIgnore = "";
    parent.appendChild(element);
    return element;
  }

  function renderNote(note) {
    const article = document.createElement("article");
    article.className = "notizenKarte";
    article.style.setProperty(
      "--notiz-farbe",
      colorValues[note.color] || colorValues.cream
    );

    const heading = document.createElement("div");
    heading.className = "notizenKarteKopf";
    addText(heading, "h3", "", note.title, true);
    if (note.important) {
      addText(
        heading,
        "span",
        "notizenWichtigMarkierung",
        "★ " + t("Wichtige Notiz"),
        false
      );
    }
    article.appendChild(heading);
    addText(article, "p", "notizenText", note.body, true);

    const metadata = document.createElement("div");
    metadata.className = "notizenMetadaten";
    addText(
      metadata,
      "span",
      "",
      t("Geschrieben von") + ": " + note.author_name,
      true
    );
    addText(
      metadata,
      "span",
      "",
      t("Erstellt am") + " " + formatDate(note.created_at),
      false
    );
    article.appendChild(metadata);

    const actions = document.createElement("div");
    actions.className = "notizenKartenAktionen";
    const edit = document.createElement("button");
    edit.type = "button";
    edit.textContent = t("Bearbeiten");
    edit.addEventListener("click", function () {
      openForm(note);
    });
    actions.appendChild(edit);

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = t("Löschen");
    remove.addEventListener("click", function () {
      if (!window.confirm(t("Diese Notiz wirklich löschen?"))) return;
      const nextState = {
        ...state,
        notes: state.notes.filter(function (entry) {
          return entry.id !== note.id;
        })
      };
      if (!persist(nextState)) return;
      if (editingId === note.id) closeForm();
      setMessage("Notiz gelöscht.");
      render();
    });
    actions.appendChild(remove);
    article.appendChild(actions);
    return article;
  }

  function render() {
    if (messageKey) message.textContent = t(messageKey);
    list.replaceChildren();
    if (!stateCanBeSaved) {
      setMessage("Notizen konnten nicht geladen werden.");
      return;
    }
    const notes = state.notes.slice().sort(function (left, right) {
      if (Boolean(left.important) !== Boolean(right.important)) {
        return left.important ? -1 : 1;
      }
      return new Date(right.created_at).getTime() -
        new Date(left.created_at).getTime();
    });
    if (!notes.length) {
      addText(list, "p", "notizenLeer", "Noch keine Notizen. Füge die erste hinzu.");
      return;
    }
    notes.forEach(function (note) {
      list.appendChild(renderNote(note));
    });
  }

  function saveNote(event) {
    event.preventDefault();
    if (!form.reportValidity()) return;

    const values = currentFormValues();
    if (!values.title.trim() || !values.body.trim() ||
        !values.author.trim()) {
      setMessage("Bitte ergänze Titel, Inhalt und Namen.");
      return;
    }
    const now = timestamp();
    const members = familyMembers();
    const authorMember = members.find(function (member) {
      return member.name.trim().toLocaleLowerCase() ===
        values.author.trim().toLocaleLowerCase();
    });
    const existing = editingId
      ? state.notes.find(function (note) {
        return note.id === editingId;
      })
      : null;
    if (editingId && !existing) {
      setMessage("Diese Notiz wurde bereits entfernt.");
      closeForm();
      return;
    }
    const record = {
      id: existing ? existing.id : newId(),
      family_id: existing ? existing.family_id || state.family_id || null
        : state.family_id || null,
      user_id: existing ? existing.user_id || state.user_id || null
        : state.user_id || null,
      member_id: authorMember && typeof authorMember.id === "string"
        ? authorMember.id
        : null,
      title: values.title.trim(),
      body: values.body.trim(),
      author_name: values.author.trim(),
      color: values.color,
      important: values.important,
      created_at: existing ? existing.created_at : now,
      updated_at: now
    };
    const nextNotes = existing
      ? state.notes.map(function (note) {
        return note.id === existing.id ? record : note;
      })
      : state.notes.concat(record);
    if (!persist({ ...state, notes: nextNotes })) return;

    closeForm();
    setMessage(existing ? "Notiz aktualisiert." : "Notiz gespeichert.");
    render();
  }

  card.addEventListener("click", function () {
    if (view.hidden) {
      view.hidden = false;
      card.setAttribute("aria-expanded", "true");
      render();
      view.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      view.hidden = true;
      card.setAttribute("aria-expanded", "false");
      closeForm();
      document.querySelector(".meni").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    }
  });

  card.addEventListener("keydown", function (event) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      card.click();
    }
  });

  addButton.addEventListener("click", function () {
    openForm(null);
  });

  document.getElementById("familienNotizAbbrechen")
    .addEventListener("click", function () {
      if (hasFormChanges() &&
          !window.confirm(t("Änderungen verwerfen?"))) return;
      closeForm();
    });

  form.addEventListener("submit", saveNote);

  document.getElementById("familienNotizenZurueck")
    .addEventListener("click", function () {
      view.hidden = true;
      card.setAttribute("aria-expanded", "false");
      closeForm();
      document.querySelector(".meni").scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });

  document.addEventListener("familienplaner:languagechange", render);
  window.addEventListener("storage", function (event) {
    if (event.key === storageKey) {
      state = loadState();
      render();
    } else if (event.key === familyKey) {
      refreshAuthorOptions();
    }
  });

  refreshAuthorOptions();
  render();
})();
