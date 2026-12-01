const grid = document.querySelector("#project-grid");
const content = window.siteContent;

document.querySelector("#hero-status").textContent = content.hero.status;
document.querySelector("#hero-description").textContent =
  content.hero.description;
document.querySelector("#about-copy").textContent = content.about;
document.querySelector("#contact-note").textContent = content.contact.note;
const contactLink = document.querySelector("#contact-link");
document.querySelector("#contact-label").textContent = content.contact.label;
contactLink.href = content.contact.href;

function renderProjects(filter = "all") {
  const projects = content.projects.filter(
    (project) => filter === "all" || project.category === filter,
  );
  if (projects.length === 0) {
    const message = document.createElement("p");
    message.className = "empty-state";
    message.textContent = "No projects in this category yet.";
    grid.replaceChildren(message);
    return;
  }
  grid.replaceChildren(
    ...projects.map((project) => {
      const article = document.createElement("article");
      article.className = "project-card";
      const visual = document.createElement("div");
      visual.className = `project-visual visual-${project.visual}`;
      visual.setAttribute("aria-hidden", "true");
      const visualLabel = document.createElement("span");
      visualLabel.textContent =
        project.visual === "type" ? "A place for ideas" : project.title;
      visual.append(visualLabel);
      const meta = document.createElement("div");
      meta.className = "project-meta";
      const category = document.createElement("span");
      category.textContent = project.categoryLabel;
      const year = document.createElement("span");
      year.textContent = project.year ?? "";
      meta.append(category, year);
      const title = document.createElement("h3");
      title.textContent = project.title;
      const description = document.createElement("p");
      description.textContent = project.description;
      article.append(visual, meta, title, description);
      if (project.link) {
        const link = document.createElement("a");
        link.className = "card-link";
        link.href = project.link;
        link.textContent = project.linkLabel;
        link.setAttribute(
          "aria-label",
          `${project.linkLabel}: ${project.title}`,
        );
        const arrow = document.createElement("span");
        arrow.setAttribute("aria-hidden", "true");
        arrow.textContent = "↗";
        link.append(arrow);
        article.append(link);
      }
      return article;
    }),
  );
}

const filters = document.querySelector(".filters");
const filterButtons = filters.querySelectorAll(".filter-button");
filters.hidden = false;
filterButtons.forEach((button) => {
  button.addEventListener("click", () => {
    filterButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-pressed", String(active));
    });
    renderProjects(button.dataset.filter);
  });
});

const themeToggle = document.querySelector(".theme-toggle");
themeToggle.hidden = false;
function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeToggle.setAttribute("aria-pressed", String(theme === "dark"));
}

let savedTheme;
try {
  savedTheme = localStorage.getItem("theme");
} catch {
  // The toggle still works for this page when browser storage is unavailable.
}
if (savedTheme === "light" || savedTheme === "dark") applyTheme(savedTheme);
themeToggle.addEventListener("click", () => {
  const nextTheme =
    document.documentElement.dataset.theme === "dark" ? "light" : "dark";
  applyTheme(nextTheme);
  try {
    localStorage.setItem("theme", nextTheme);
  } catch {
    // Keep the selected theme for the current page.
  }
});

renderProjects();
