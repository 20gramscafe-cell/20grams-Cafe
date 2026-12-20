"use strict";
(() => {
  const API = "https://qnkddysjbiauplefuxaq.supabase.co/functions/v1/demo-gateway";
  const $ = (s) => document.querySelector(s);
  let passHash = "";
  const msg = (value) => { const el = $("#msg"); if (el) el.textContent = value; };
  const dt = (value) => value ? new Date(value).toLocaleString("ar-EG") : "—";

  async function hash(value) {
    if (!globalThis.crypto?.subtle) throw new Error("المتصفح لا يدعم التشفير الآمن. افتح الصفحة من رابط HTTPS وحدّث المتصفح.");
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
    return Array.from(new Uint8Array(digest), (x) => x.toString(16).padStart(2, "0")).join("");
  }

  async function call(body) {
    const response = await fetch(API, {
      method: "POST",
      mode: "cors",
      cache: "no-store",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || ("فشل الاتصال بالخادم (" + response.status + ")"));
    return data;
  }

  async function load() {
    try {
      const result = await call({ action: "list_links", password_hash: passHash });
      const rows = Array.isArray(result.data) ? result.data : [];
      $("#list").innerHTML = rows.length ? rows.map((item) =>
        '<div class="item"><b>' + (item.page_type === "customer" ? "صفحة العميل" : "لوحة الإدارة") +
        '</b> — ' + (item.revoked_at ? "ملغي" : "نشط") +
        '<br><small>إنشاء: ' + dt(item.created_at) + ' · فتح: ' + dt(item.consumed_at) +
        ' · الصلاحية: بدون مدة انتهاء</small>' +
        (item.revoked_at ? "" : '<p><button class="danger" type="button" data-id="' + item.id + '">إلغاء الرابط</button></p>') +
        '</div>'
      ).join("") : "لا توجد روابط";
      $("#list").querySelectorAll("[data-id]").forEach((button) => {
        button.addEventListener("click", async () => {
          if (!confirm("إلغاء الرابط؟")) return;
          button.disabled = true;
          try {
            await call({ action: "revoke_link", id: button.dataset.id, password_hash: passHash });
            msg("تم إلغاء الرابط، ولن يعمل بعد الآن.");
            await load();
          } catch (error) {
            msg(error.message || "تعذر إلغاء الرابط");
            button.disabled = false;
          }
        });
      });
      msg("تم التحقق من كلمة المرور");
    } catch (error) {
      msg(error.message || "تعذر تحميل الروابط");
    }
  }

  async function createDemoLink() {
    const button = $("#create");
    if (!button || button.disabled) return;
    const password = $("#password").value;
    if (!password) {
      msg("اكتب كلمة مرور الإدارة أولاً");
      $("#password").focus();
      return;
    }
    button.disabled = true;
    button.textContent = "جارٍ إنشاء الرابط...";
    msg("بدأ تنفيذ طلب إنشاء الرابط...");
    try {
      passHash = await hash(password);
      const type = $("#type").value;
      const result = await call({ action: "create_link", page_type: type, password_hash: passHash });
      if (!result.token || !/^[a-f0-9]{64}$/.test(result.token)) throw new Error("الخادم لم يُرجع رابطًا صالحًا.");
      const base = new URL(".", location.href);
      const url = type === "customer"
        ? new URL("./#" + "demo=" + result.token, base).href
        : new URL("./demo-admin.html#" + result.token, base).href;
      $("#created").innerHTML = '<div class="linkbox"><input id="url" readonly><button id="copy" type="button">نسخ الرابط</button></div><small>الرابط يظل نشطًا حتى تقوم بإلغائه يدويًا.</small>';
      $("#url").value = url;
      $("#copy").addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(url);
          msg("تم نسخ الرابط");
        } catch (_) {
          $("#url").focus();
          $("#url").select();
          msg("حدد الرابط وانسخه يدويًا");
        }
      });
      msg("تم إنشاء الرابط بنجاح");
      await load();
    } catch (error) {
      msg(error.message || "تعذر إنشاء الرابط");
    } finally {
      button.disabled = false;
      button.textContent = "إنشاء رابط";
    }
  }

  function start() {
    const createButton = $("#create");
    const loadButton = $("#load");
    if (!createButton || !loadButton) {
      msg("تعذر العثور على أزرار الصفحة. أعد تحميل الصفحة.");
      return;
    }
    createButton.addEventListener("click", createDemoLink);
    loadButton.addEventListener("click", async () => {
      try {
        passHash = await hash($("#password").value);
        await load();
      } catch (error) {
        msg(error.message || "تعذر التحقق من كلمة المرور");
      }
    });
    msg("صفحة إدارة الروابط جاهزة. أدخل كلمة مرور الإدارة.");
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start, { once: true });
  else start();
  window.addEventListener("error", (event) => msg("خطأ في الصفحة: " + (event.message || "خطأ JavaScript")));
  window.addEventListener("unhandledrejection", (event) => msg("خطأ أثناء التنفيذ: " + (event.reason?.message || String(event.reason || "غير معروف"))));
})();