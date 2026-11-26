export async function menuItem(page, menu, name) {
  await page
    .getByRole("menubar")
    .getByRole("menuitem", { name: menu, exact: true })
    .click();
  return page.getByRole("menu").getByRole("menuitem", { name, exact: true });
}

export async function chooseMenu(page, menu, name) {
  await (await menuItem(page, menu, name)).click();
}
