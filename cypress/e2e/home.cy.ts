describe('Home Page', () => {
  it('should load the home page', () => {
    cy.visit('/event')
    cy.contains('button', 'Create Event')
  })

  it('opens a created event without leaving the edit form unavailable', () => {
    const title = `Navigation test ${Date.now()}`

    cy.visit('/event')
    cy.get('#title').type(title)
    cy.get('#date').type('2025-01-01')
    cy.contains('button', 'Create Event').click()

    cy.url().should('match', /\/$/)
    cy.contains(title).click()
    cy.url().should('match', /\/event\/[^/]+$/)
    cy.get('#title').should('have.value', title)
    cy.contains('Loading...').should('not.exist')
  })

  it('restores a deleted card between its neighbors after undo', () => {
    const runId = Date.now()
    const titles = ['First', 'Middle', 'Last'].map(
      (label) => `${label} milestone ${runId}`,
    )

    titles.forEach((title, index) => {
      cy.visit('/event')
      cy.get('#title').type(title)
      cy.get('#date').type(index === 0 ? '2025-01-01' : '2025-01-02')
      cy.contains('button', 'Create Event').click()
      cy.url().should('match', /\/$/)
    })

    cy.contains('[data-slot="card-title"]', titles[1]).click()
    cy.contains('button', /^Delete$/).click()
    cy.get('dialog[open]').contains('button', 'Delete event').click()

    const activeTitles =
      '[data-testid="tag-swipe-surface"] > div > [aria-hidden="false"] [data-slot="card-title"]'
    const ownTitles = ($cards: JQuery<HTMLElement>) =>
      $cards
        .toArray()
        .map((card) => card.textContent)
        .filter((title) => title && titles.includes(title))
    cy.get(activeTitles).should(($cards) => {
      expect(ownTitles($cards)).to.deep.equal([titles[0], titles[2]])
    })
    cy.contains('button', 'Undo').click()
    cy.get(activeTitles).should(($cards) => {
      expect(ownTitles($cards)).to.deep.equal(titles)
    })
  })
})
