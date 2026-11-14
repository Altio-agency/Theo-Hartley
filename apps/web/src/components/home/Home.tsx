'use client';

import { brand } from '@/data/brand.config';
import { chapters } from '@/data/gallery';
import { openJourneys } from '@/data/journeys';
import { routeStops, shopMeta, shopPhotos, ticker } from '@/data/site';
import { fmt, type Messages } from '@/i18n';
import { dateRange, formatDate, formatMonth } from '@/lib/format';
import { useFormatMoney, useI18n } from '@/lib/i18n-client';
import { seatsFor, useDemo } from '@/lib/store';
import { Button, Eyebrow, LocLink, Media, Rich } from '@/components/ui/Primitives';
import { Monogram } from '@/components/layout/Chrome';
import styles from './Home.module.scss';

type Props = { home: Messages['home']; items: Messages['journeys']['items']; rule: string };

function Compass() {
  return (
    <svg className={styles.compass} viewBox="0 0 100 100" fill="none" stroke="currentColor" strokeWidth="1" aria-hidden="true">
      <circle cx="50" cy="50" r="46" />
      <circle cx="50" cy="50" r="36" strokeDasharray="2 4" />
      <path d="M50 8 58 50 50 92 42 50Z" fill="currentColor" fillOpacity=".12" />
      <path d="M8 50 50 42 92 50 50 58Z" />
      <circle cx="50" cy="50" r="4" fill="var(--c-lime)" />
    </svg>
  );
}

function SeatMeter({ left, total }: { left: number; total: number }) {
  return (
    <span className={`seats ${styles.seatMeter}`} aria-hidden="true">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={`seat ${i >= total - left ? styles.seatFree : ''}`} />
      ))}
    </span>
  );
}

export default function Home({ home: h, items, rule }: Props) {
  const { t, locale } = useI18n();
  const demo = useDemo();
  const money = useFormatMoney();
  const next = openJourneys[0];
  const nextLeft = seatsFor(demo, next.slug).seats;
  const gallery = chapters.flatMap((c) => c.rows.flatMap((r) => r.items)).filter((_, i) => i % 3 === 0).slice(0, 12);
  const track = [...ticker, ...ticker];

  return (
    <>
      {/* hero */}
      <section className="grid-bg">
        <div className={`container ${styles.heroGrid}`}>
          <div>
            <Eyebrow>{h.hero.eyebrow}</Eyebrow>
            <h1 className={`display-1 ${styles.heroTitle}`}>
              <Rich text={h.hero.title} />
            </h1>
            <p className={`lead ${styles.heroLead}`}>{h.hero.lead}</p>
            <div className={styles.heroActions}>
              <Button href={`/journeys/${next.slug}`}>{t.btn.seeNext}</Button>
              <LocLink href="/the-bus" className="link-underline">
                {t.btn.meetBus}
              </LocLink>
            </div>
            <dl className={styles.facts}>
              <div className={styles.fact}>
                <dt className={styles.factNum}>{brand.booking.seatsTotal}</dt>
                <dd className={styles.factLabel}>{h.hero.seatsOnBoard}</dd>
              </div>
              <div className={styles.fact}>
                <dt className={styles.factNum}>1</dt>
                <dd className={styles.factLabel}>{h.hero.routePerMonth}</dd>
              </div>
              <div className={styles.fact}>
                <dt className={styles.factNum}>{h.hero.plusYou}</dt>
                <dd className={styles.factLabel}>{h.hero.ownVehicle}</dd>
              </div>
            </dl>
          </div>
          <div className={styles.heroArt}>
            <div className={styles.heroMain}>
              <div className="plate plate--blue">
                <div className={`plate__ph ${styles.heroPhoto}`}>
                  <Media id="bus-below-hills" priority sizes="(min-width: 1024px) 28rem, 90vw" />
                </div>
                <div className="plate__cap">
                  <span>{h.hero.plate1}</span>
                  <span>N 35°46′</span>
                </div>
              </div>
            </div>
            <div className={styles.sticker}>{fmt(h.hero.sticker.replace(/^\d+/, '{left}'), { left: nextLeft })}</div>
            <div className={`plate plate--ink ${styles.heroSmall}`}>
              <div className={`plate__ph ${styles.heroSmallPhoto}`}>
                <Media id="dunes-last-light" sizes="18rem" />
              </div>
              <div className="plate__cap">
                <span>{h.hero.plate2}</span>
                <span>6:12 p.m.</span>
              </div>
            </div>
            <Compass />
          </div>
        </div>
        <div className="marquee" aria-hidden="true">
          <div className="marquee__track">
            {track.map((x, i) => (
              <span key={i}>
                <b>■</b> {x}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* departures */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="stack--sm stack">
              <Eyebrow>{h.board.kicker}</Eyebrow>
              <h2 className="display-2">{h.board.title}</h2>
            </div>
            <p>{h.board.lead}</p>
          </div>
          <div className={styles.board} role="table" aria-label={h.board.title}>
            <div className={styles.boardHead} role="row">
              <span role="columnheader">{h.board.date}</span>
              <span role="columnheader" />
              <span role="columnheader">{h.board.route}</span>
              <span role="columnheader">{h.board.days}</span>
              <span role="columnheader">{h.board.seats}</span>
              <span role="columnheader">{h.board.from}</span>
              <span role="columnheader" />
            </div>
            {openJourneys.map((j, i) => {
              const left = seatsFor(demo, j.slug).seats;
              const copy = items[j.slug as keyof typeof items];
              return (
                <div key={j.slug} className={`${styles.row} ${i === 0 ? styles.rowNext : ''}`} role="row">
                  <div className={styles.rowDate} role="cell">
                    <span className={styles.rowDay}>{formatDate(j.start, locale, 'day')}</span>
                    <span className={styles.rowMonth}>{formatMonth(j.start, locale)}</span>
                  </div>
                  <div className={`${styles.rowPhoto} zoom`} role="cell">
                    <Media id={j.cover} sizes="10rem" />
                  </div>
                  <div className={styles.rowMain} role="cell">
                    <h3 className={styles.rowTitle}>{copy.title}</h3>
                    <p className={styles.rowSub}>{j.towns.join(' · ')}</p>
                  </div>
                  <div className={styles.rowDays} role="cell">
                    {fmt(t.units.daysShort, { n: j.days })}
                  </div>
                  <div className={styles.rowSeats} role="cell">
                    <SeatMeter left={left} total={j.seats} />
                    <span className={styles.rowLeft}>{fmt(t.units.seatsLeft, { n: left, total: j.seats })}</span>
                  </div>
                  <div className={styles.rowPrice} role="cell">
                    {money(j.price)}
                  </div>
                  <div className={styles.rowAction} role="cell">
                    <LocLink href={`/journeys/${j.slug}`} className={`${styles.holdLink} ${i === 0 ? styles.holdLinkLime : ''}`} aria-label={`${t.btn.holdSeat}: ${copy.title}, ${dateRange(j.start, j.end, locale)}`}>
                      <span>{t.btn.holdSeat}</span>
                      <span aria-hidden="true">→</span>
                    </LocLink>
                  </div>
                </div>
              );
            })}
          </div>
          <p className={styles.rule}>{fmt(rule, { price: money(openJourneys[0].ownPrice) })}</p>
        </div>
      </section>

      {/* the bus */}
      <section className={styles.busSection}>
        <div className={styles.busBg}>
          <Media id="bus-aisle" alt={h.bus.alt} sizes="100vw" />
        </div>
        <div className={`container ${styles.busInner}`}>
          <Eyebrow plain>
            <span className={styles.busKicker}>{h.bus.kicker}</span>
          </Eyebrow>
          <h2 className={`display-2 ${styles.busTitle}`}>
            <Rich text={h.bus.title} />
          </h2>
          <div className={styles.legend}>
            <p className="mono muted">{h.bus.legend}</p>
            <ol style={{ margin: 0, padding: 0, listStyle: 'none' }}>
              {h.bus.items.map((it, i) => (
                <li key={it} className={styles.legendItem}>
                  <span>{i + 1}</span>
                  <span>{it}</span>
                </li>
              ))}
            </ol>
            <p style={{ marginBlockStart: '1rem' }}>
              <LocLink href="/journal/laying-the-floor" className="link-underline">
                {h.bus.log}
              </LocLink>
            </p>
          </div>
        </div>
      </section>

      {/* route */}
      <section className="section">
        <div className="container">
          <div className="stack">
            <Eyebrow>{h.route.kicker}</Eyebrow>
            <h2 className="display-2">
              <Rich text={h.route.title} />
            </h2>
          </div>
          <ol className={styles.stops} style={{ marginBlockStart: '2.5rem', listStyle: 'none', paddingInline: 0 }}>
            {routeStops.map((s) => (
              <li key={s.name} className={styles.stop}>
                <div className="ph ph--portrait zoom">
                  <Media id={s.photo} sizes="(min-width: 1024px) 12vw, 40vw" />
                </div>
                <p className={styles.stopKm}>Km {s.km}</p>
                <p className={styles.stopName}>{s.name}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* gallery teaser */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="stack">
              <Eyebrow>{h.gallery.kicker}</Eyebrow>
              <h2 className="display-2">{h.gallery.title}</h2>
            </div>
            <Button href="/gallery" variant="ink" size="sm">
              {t.btn.openGallery}
            </Button>
          </div>
          <div className={styles.contact}>
            {gallery.map((g, i) => (
              <LocLink key={g.id} href={`/gallery?photo=${g.id}`} className="ph ph--portrait zoom" aria-label={`${i + 1}`}>
                <Media id={g.id} sizes="(min-width: 1024px) 15vw, 30vw" />
              </LocLink>
            ))}
          </div>
        </div>
      </section>

      {/* driver */}
      <section className="section">
        <div className="container">
          <div className={styles.driver}>
            <div className={styles.driverText}>
              <div>
                <Eyebrow plain>{h.driver.kicker}</Eyebrow>
                <blockquote className={`display-3 ${styles.driverQuote}`}>
                  <Rich text={h.driver.quote} />
                </blockquote>
              </div>
              <div className={styles.driverBy}>
                <div>
                  <span className={styles.driverName}>{brand.name}</span>
                  <span className={styles.driverRole}>{h.driver.role}</span>
                </div>
                <LocLink href="/about" className="link-underline">
                  {t.btn.readStory} →
                </LocLink>
              </div>
            </div>
            <div className={styles.driverPhoto}>
              <Media id="bus-snow" sizes="(min-width: 1024px) 45vw, 100vw" />
            </div>
          </div>
        </div>
      </section>

      {/* prints */}
      <section className="section">
        <div className="container">
          <div className="section-head">
            <div className="stack">
              <Eyebrow>{h.prints.kicker}</Eyebrow>
              <h2 className="display-2">
                <Rich text={h.prints.title} />
              </h2>
            </div>
            <p>{h.prints.lead}</p>
          </div>
          <div className={styles.prints}>
            {shopPhotos.slice(0, 4).map((id) => (
              <LocLink key={id} href={`/prints/${id}`} className={styles.print}>
                <div className="ph ph--portrait wm zoom">
                  <Media id={id} sizes="(min-width: 1024px) 22vw, 45vw" />
                </div>
                <p className={styles.printMeta}>
                  <span>{shopMeta[id].place}</span>
                  <span>{money(brand.licences.personal)}</span>
                </p>
              </LocLink>
            ))}
          </div>
        </div>
      </section>

      {/* booking steps */}
      <section className="section">
        <div className="container">
          <Eyebrow>{h.steps.kicker}</Eyebrow>
          <ol className={styles.how} style={{ marginBlockStart: '2rem', listStyle: 'none', paddingInline: 0 }}>
            {h.steps.items.map((s, i) => (
              <li key={s.t} className={styles.howItem}>
                <span className={styles.howNum}>{i + 1}</span>
                <h3 className="heading">{s.t}</h3>
                <p className="muted small">{s.d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* closing call */}
      <section className="section">
        <div className="container">
          <div className={styles.close}>
            <div className={styles.closeText}>
              <Monogram size={44} />
              <h2 className="display-2">
                <Rich text={h.close.title} />
              </h2>
              <div>
                <Button href="/journeys" variant="lime">
                  {t.btn.bookJourney}
                </Button>
              </div>
            </div>
            <div className={styles.closePhoto}>
              <Media id="tent-night" sizes="(min-width: 1024px) 45vw, 100vw" />
            </div>
          </div>
        </div>
      </section>
      <div style={{ blockSize: 'clamp(4rem, 3rem + 5vw, 7.5rem)' }} />
    </>
  );
}
