import Link from "next/link";
import {
  ArrowUpRight,
  ArrowRight,
  MoveDown,
  UtensilsCrossed,
  Clock3,
  MapPin,
  Star,
} from "lucide-react";

import AdminPanelButton from "@/components/AdminPanelButton";

const photos = {
  hero: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=2000&q=85",
  dining:
    "https://images.unsplash.com/photo-1414235077428-338989a2e8c0?auto=format&fit=crop&w=1300&q=85",
  food:
    "https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1100&q=85",
  atmosphere:
    "https://images.unsplash.com/photo-1515003197210-e0cd71810b5f?auto=format&fit=crop&w=1100&q=85",
};

const experiences = [
  {
    number: "01",
    title: "A thoughtful menu",
    description:
      "A celebration of flavour, texture and the art of preparing something memorable.",
    icon: UtensilsCrossed,
  },
  {
    number: "02",
    title: "An intimate setting",
    description:
      "Thoughtful details, warm surroundings and a space designed to make you feel at home.",
    icon: Star,
  },
  {
    number: "03",
    title: "Made for moments",
    description:
      "From casual evenings to special celebrations, every visit deserves something exceptional.",
    icon: Clock3,
  },
];

export default function HomePage() {
  return (
    <div className="savoria-site">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;500;600;700&family=Playfair+Display:ital,wght@0,400;0,500;0,600;1,400;1,500&display=swap');

        .savoria-site {
          --dark: #211A17;
          --ivory: #F4EDE3;
          --paper: #FAF7F1;
          --copper: #B96B4B;
          --muted: #80756D;

          background: var(--paper);
          color: var(--dark);
          font-family: 'DM Sans', Arial, sans-serif;
          overflow-x: hidden;
        }

        .savoria-site *,
        .savoria-site *::before,
        .savoria-site *::after {
          box-sizing: border-box;
        }

        .savoria-site a {
          text-decoration: none;
          color: inherit;
        }

        .savoria-site h1,
        .savoria-site h2,
        .savoria-site h3,
        .savoria-site p {
          margin: 0;
        }

        .savoria-site .serif {
          font-family: 'Playfair Display', Georgia, serif;
        }

        .savoria-site .eyebrow {
          display: flex;
          align-items: center;
          gap: 13px;
          font-size: 10px;
          letter-spacing: 3px;
          text-transform: uppercase;
          font-weight: 700;
        }

        .savoria-site .eyebrow::before {
          content: '';
          width: 28px;
          height: 1px;
          background: currentColor;
          opacity: .7;
        }

        /* NAVIGATION */

        .savoria-site .nav {
          position: absolute;
          z-index: 10;
          left: 0;
          right: 0;
          top: 0;

          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 25px;

          padding: 24px 6%;
          color: #FFFFFF;
          border-bottom: 1px solid rgba(255,255,255,.18);
        }

        .savoria-site .logo {
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 32px;
          font-weight: 600;
          letter-spacing: -1.5px;
          white-space: nowrap;
        }

        .savoria-site .logo span {
          color: #D99B74;
        }

        .savoria-site .nav-links {
          display: flex;
          align-items: center;
          justify-content: flex-end;
          gap: 20px;
          flex-wrap: wrap;
        }

        .savoria-site .nav-links > a {
          font-size: 11px;
          letter-spacing: 1px;
          text-transform: uppercase;
          font-weight: 700;
          transition: color .2s ease;
        }

        .savoria-site .nav-links > a:hover {
          color: #E8B092;
        }

        .savoria-site .nav-cta {
          padding: 13px 18px;
          border: 1px solid rgba(255,255,255,.65);

          display: inline-flex;
          align-items: center;
          gap: 10px;
        }

        .savoria-site .staff-login {
          background: #B96B4B;
          border-color: #B96B4B;
          color: #FFFFFF !important;
        }

        .savoria-site .staff-login:hover {
          background: #A65B3C;
        }

        /* HERO */

        .savoria-site .hero {
          min-height: 790px;
          min-height: min(900px, 100svh);

          position: relative;
          display: flex;
          align-items: center;

          background: #33251F;
          color: #FFFFFF;
        }

        .savoria-site .hero-image {
          position: absolute;
          inset: 0;

          background-image:
            linear-gradient(
              90deg,
              rgba(16,12,10,.86) 0%,
              rgba(16,12,10,.61) 42%,
              rgba(16,12,10,.19) 100%
            ),
            linear-gradient(
              0deg,
              rgba(16,12,10,.65) 0%,
              transparent 35%
            ),
            url('${photos.hero}');

          background-size: cover;
          background-position: center;
        }

        .savoria-site .hero-inner {
          position: relative;
          z-index: 1;
          width: 100%;
          padding: 170px 11% 125px;
        }

        .savoria-site .hero-label {
          color: #F2C4A9;
          margin-bottom: 31px;
        }

        .savoria-site .hero-title {
          font-size: clamp(65px, 8.4vw, 122px);
          line-height: 1.04;
          letter-spacing: -3.5px;
          font-weight: 400;
          max-width: 1030px;
        }

        .savoria-site .hero-title em {
          color: #D99B74;
          font-weight: 400;
        }

        .savoria-site .hero-description {
          max-width: 435px;
          color: #E9E0D8;
          font-size: 15px;
          line-height: 1.9;
          margin-top: 32px;
          margin-bottom: 35px;
        }

        .savoria-site .button {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 22px;

          padding: 19px 27px;
          text-transform: uppercase;
          font-size: 11px;
          letter-spacing: 1.4px;
          font-weight: 700;

          transition:
            transform .2s ease,
            background .2s ease;
        }

        .savoria-site .button:hover {
          transform: translateY(-3px);
        }

        .savoria-site .button-copper {
          background: var(--copper);
          color: white;
        }

        .savoria-site .button-copper:hover {
          background: #A95D3E;
        }

        .savoria-site .button-outline {
          border: 1px solid rgba(255,255,255,.5);
          color: white;
        }

        .savoria-site .hero-actions {
          display: flex;
          align-items: center;
          gap: 14px;
          flex-wrap: wrap;
        }

        .savoria-site .hero-bottom {
          position: absolute;
          bottom: 35px;
          left: 6%;
          right: 6%;
          z-index: 2;

          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 20px;

          color: #EEE3DC;
          font-size: 10px;
          letter-spacing: 2px;
          text-transform: uppercase;
        }

        .savoria-site .scroll-indicator {
          display: inline-flex;
          gap: 11px;
          align-items: center;
        }

        /* INTRO */

        .savoria-site .intro {
          background: var(--ivory);
          padding: 110px 8%;
          text-align: center;
        }

        .savoria-site .intro-content {
          max-width: 850px;
          margin: auto;
        }

        .savoria-site .intro .eyebrow {
          color: var(--copper);
          justify-content: center;
          margin-bottom: 27px;
        }

        .savoria-site .intro h2 {
          font-size: clamp(37px, 5.2vw, 66px);
          font-weight: 400;
          line-height: 1.25;
          letter-spacing: -1.5px;
        }

        .savoria-site .intro h2 em {
          color: var(--copper);
          font-weight: 400;
        }

        .savoria-site .intro p {
          max-width: 610px;
          margin: 26px auto 0;
          color: #70645D;
          font-size: 15px;
          line-height: 2;
        }

        .savoria-site .ornament {
          color: var(--copper);
          font-size: 24px;
          letter-spacing: 17px;
          margin-top: 35px;
        }

        /* STORY */

        .savoria-site .story {
          padding: 110px 8%;
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: min(9vw, 120px);
          align-items: center;
        }

        .savoria-site .story-image-wrap {
          position: relative;
          padding-bottom: 45px;
          padding-right: 35px;
        }

        .savoria-site .story-image {
          width: 100%;
          aspect-ratio: 4 / 5;
          object-fit: cover;
          display: block;
        }

        .savoria-site .story-image-accent {
          position: absolute;
          bottom: 0;
          right: 0;

          background: var(--dark);
          color: var(--ivory);
          padding: 30px 28px;
          width: 185px;
        }

        .savoria-site .story-image-accent strong {
          display: block;
          font-family: 'Playfair Display', Georgia, serif;
          font-size: 39px;
          font-weight: 400;
          margin-bottom: 8px;
        }

        .savoria-site .story-image-accent span {
          font-size: 10px;
          letter-spacing: 1.5px;
          line-height: 1.7;
          text-transform: uppercase;
        }

        .savoria-site .story-content .eyebrow {
          color: var(--copper);
          margin-bottom: 30px;
        }

        .savoria-site .story-content h2 {
          font-size: clamp(39px, 4.6vw, 66px);
          line-height: 1.19;
          font-weight: 400;
          letter-spacing: -1.5px;
          margin-bottom: 30px;
        }

        .savoria-site .story-content h2 em {
          color: var(--copper);
        }

        .savoria-site .story-content > p {
          color: var(--muted);
          font-size: 15px;
          line-height: 2;
          max-width: 490px;
          margin-bottom: 20px;
        }

        .savoria-site .text-link {
          display: inline-flex;
          align-items: center;
          gap: 16px;
          padding-bottom: 10px;

          border-bottom: 1px solid var(--copper);
          color: var(--copper);

          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 2px;
          font-weight: 700;
          margin-top: 20px;
        }

        /* EXPERIENCE */

        .savoria-site .experiences {
          background: var(--dark);
          color: var(--ivory);
          padding: 110px 8% 120px;
        }

        .savoria-site .section-head {
          max-width: 1150px;
          margin: 0 auto 60px;

          display: flex;
          align-items: end;
          justify-content: space-between;
          gap: 35px;
        }

        .savoria-site .section-head .eyebrow {
          color: #D99B74;
          margin-bottom: 24px;
        }

        .savoria-site .section-head h2 {
          font-size: clamp(41px, 5vw, 69px);
          line-height: 1.2;
          font-weight: 400;
          letter-spacing: -1.5px;
        }

        .savoria-site .section-head h2 em {
          color: #D99B74;
        }

        .savoria-site .section-head > p {
          max-width: 285px;
          color: #BEB0A6;
          line-height: 1.9;
          font-size: 13px;
        }

        .savoria-site .experience-grid {
          max-width: 1150px;
          margin: auto;

          display: grid;
          grid-template-columns: repeat(3, 1fr);
          border-top: 1px solid rgba(255,255,255,.2);
        }

        .savoria-site .experience-card {
          padding: 35px 35px 20px 0;
          min-height: 250px;
        }

        .savoria-site .experience-card + .experience-card {
          padding-left: 35px;
          border-left: 1px solid rgba(255,255,255,.16);
        }

        .savoria-site .experience-number {
          color: #C58B6F;
          font-size: 11px;
          letter-spacing: 2px;
        }

        .savoria-site .experience-card h3 {
          font-size: 27px;
          font-weight: 400;
          margin: 24px 0 15px;
        }

        .savoria-site .experience-card p {
          color: #BEB0A6;
          font-size: 13px;
          line-height: 2;
        }

        /* GALLERY */

        .savoria-site .gallery {
          display: grid;
          grid-template-columns: 1.15fr .85fr;
          height: 550px;
        }

        .savoria-site .gallery-image {
          background-size: cover;
          background-position: center;
          position: relative;
          min-width: 0;
        }

        .savoria-site .gallery-image::after {
          content: '';
          position: absolute;
          inset: 0;
          background: rgba(20,15,12,.12);
        }

        .savoria-site .gallery-one {
          background-image: url('${photos.food}');
        }

        .savoria-site .gallery-two {
          background-image: url('${photos.atmosphere}');
        }

        /* CALL TO ACTION */

        .savoria-site .cta {
          padding: 120px 20px;
          text-align: center;
          background: var(--ivory);
        }

        .savoria-site .cta .eyebrow {
          justify-content: center;
          color: var(--copper);
          margin-bottom: 25px;
        }

        .savoria-site .cta h2 {
          font-size: clamp(43px, 6vw, 78px);
          font-weight: 400;
          line-height: 1.18;
          letter-spacing: -2px;
          max-width: 850px;
          margin: 0 auto;
        }

        .savoria-site .cta h2 em {
          color: var(--copper);
        }

        .savoria-site .cta > p {
          color: var(--muted);
          margin: 25px auto 35px;
          line-height: 1.9;
          max-width: 525px;
        }

        /* FOOTER */

        .savoria-site .footer {
          background: #1B1512;
          color: #F4EDE3;
          padding: 70px 8% 25px;
        }

        .savoria-site .footer-top {
          display: grid;
          grid-template-columns: 1.3fr 1fr 1fr;
          gap: 60px;
          padding-bottom: 65px;
        }

        .savoria-site .footer-brand p {
          color: #9D9088;
          line-height: 1.9;
          font-size: 13px;
          max-width: 310px;
          margin-top: 20px;
        }

        .savoria-site .footer h3 {
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 2px;
          color: #D99B74;
          margin-bottom: 23px;
        }

        .savoria-site .footer-links {
          display: grid;
          gap: 15px;
          color: #CFC0B6;
          font-size: 13px;
        }

        .savoria-site .footer-links a:hover {
          color: #D99B74;
        }

        .savoria-site .footer-bottom {
          border-top: 1px solid rgba(255,255,255,.14);
          padding-top: 25px;

          display: flex;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 15px;

          font-size: 11px;
          color: #9D9088;
        }

        /* RESPONSIVE */

        @media (max-width: 1100px) {
          .savoria-site .nav {
            padding: 20px 4%;
          }

          .savoria-site .nav-links {
            gap: 12px;
          }

          .savoria-site .nav-links > a {
            font-size: 10px;
          }
        }

        @media (max-width: 900px) {
          .savoria-site .nav {
            position: relative;
            background: var(--dark);
            align-items: flex-start;
          }

          .savoria-site .hero-inner {
            padding: 95px 8% 110px;
          }

          .savoria-site .story {
            gap: 40px;
            padding: 85px 6%;
          }

          .savoria-site .experience-card {
            padding-right: 20px;
          }

          .savoria-site .experience-card + .experience-card {
            padding-left: 20px;
          }

          .savoria-site .footer-top {
            gap: 35px;
          }
        }

        @media (max-width: 650px) {
          .savoria-site .nav {
            padding: 20px;
            flex-direction: column;
            gap: 20px;
          }

          .savoria-site .logo {
            font-size: 27px;
          }

          .savoria-site .nav-links {
            justify-content: flex-start;
            gap: 10px;
            width: 100%;
          }

          .savoria-site .nav-links > a {
            font-size: 10px;
            letter-spacing: .5px;
          }

          .savoria-site .nav-cta {
            padding: 10px 12px;
          }

          .savoria-site .hero {
            min-height: 680px;
          }

          .savoria-site .hero-image {
            background-position: 60% center;
            background-image:
              linear-gradient(
                90deg,
                rgba(16,12,10,.84),
                rgba(16,12,10,.48)
              ),
              url('${photos.hero}');
          }

          .savoria-site .hero-inner {
            padding: 90px 24px 120px;
          }

          .savoria-site .hero-title {
            font-size: clamp(53px, 12.5vw, 76px);
            letter-spacing: -2px;
          }

          .savoria-site .hero-description {
            font-size: 14px;
          }

          .savoria-site .hero-bottom {
            left: 24px;
            right: 24px;
          }

          .savoria-site .hero-bottom > span:last-child {
            display: none;
          }

          .savoria-site .intro {
            padding: 85px 22px;
          }

          .savoria-site .story {
            grid-template-columns: 1fr;
            padding: 75px 22px;
            gap: 55px;
          }

          .savoria-site .story-image-wrap {
            padding-right: 22px;
          }

          .savoria-site .story-content h2 {
            font-size: 43px;
          }

          .savoria-site .experiences {
            padding: 80px 24px;
          }

          .savoria-site .section-head {
            display: block;
            margin-bottom: 35px;
          }

          .savoria-site .section-head > p {
            margin-top: 22px;
          }

          .savoria-site .experience-grid {
            grid-template-columns: 1fr;
          }

          .savoria-site .experience-card,
          .savoria-site .experience-card + .experience-card {
            border-left: 0;
            border-bottom: 1px solid rgba(255,255,255,.16);
            padding: 29px 0;
            min-height: auto;
          }

          .savoria-site .gallery {
            height: 340px;
            grid-template-columns: 1fr 1fr;
          }

          .savoria-site .cta {
            padding: 85px 24px;
          }

          .savoria-site .footer {
            padding: 60px 24px 25px;
          }

          .savoria-site .footer-top {
            grid-template-columns: 1fr 1fr;
            gap: 45px 25px;
          }

          .savoria-site .footer-brand {
            grid-column: 1 / -1;
          }
        }

        @media (prefers-reduced-motion: reduce) {
          .savoria-site *,
          .savoria-site *::before,
          .savoria-site *::after {
            transition: none !important;
            scroll-behavior: auto !important;
          }
        }
      `}</style>

      {/* NAVIGATION */}
      <header className="nav">
        <Link href="/" className="logo">
          Savoria<span>.</span>
        </Link>

        <nav className="nav-links" aria-label="Main navigation">
          <Link href="/menu">Our Menu</Link>

          <Link href="#story">Our Story</Link>

          <Link href="#experience">Experience</Link>

          <AdminPanelButton />

          <Link href="/admin/login" className="nav-cta staff-login">
            Staff Login
          </Link>

          <Link href="/login">Sign In</Link>

          <Link href="/register" className="nav-cta">
            Join Us <ArrowUpRight size={14} />
          </Link>
        </nav>
      </header>

      {/* HERO */}
      <section className="hero">
        <div className="hero-image" aria-hidden="true" />

        <div className="hero-inner">
          <p className="eyebrow hero-label">
            AN EXPERIENCE BEYOND THE ORDINARY
          </p>

          <h1 className="serif hero-title">
            Where every
            <br />
            flavour tells
            <br />
            <em>a story.</em>
          </h1>

          <p className="hero-description">
            A place for beautiful food, meaningful conversations,
            and evenings that deserve to be remembered.
          </p>

          <div className="hero-actions">
            <Link href="/menu" className="button button-copper">
              Explore Our Menu
              <ArrowUpRight size={17} />
            </Link>

            <Link href="#story" className="button button-outline">
              Discover Savoria
            </Link>
          </div>
        </div>

        <div className="hero-bottom">
          <Link href="#story" className="scroll-indicator">
            <MoveDown size={16} />
            SCROLL TO DISCOVER
          </Link>

          <span>
            GOOD FOOD · GOOD COMPANY · GREAT MOMENTS
          </span>
        </div>
      </section>

      {/* INTRO */}
      <section className="intro">
        <div className="intro-content">
          <p className="eyebrow">
            A LITTLE SOMETHING SPECIAL
          </p>

          <h2 className="serif">
            More than a meal.
            <br />
            <em>A moment worth savouring.</em>
          </h2>

          <p>
            We believe that extraordinary dining isn't just about
            what's on the plate. It's the atmosphere, the people
            around you, and the small details that turn an ordinary
            evening into a beautiful memory.
          </p>

          <div className="ornament" aria-hidden="true">
            ✦ ✦ ✦
          </div>
        </div>
      </section>

      {/* STORY */}
      <section className="story" id="story">
        <div className="story-image-wrap">
          <img
            src={photos.dining}
            alt="Elegantly prepared restaurant dining table"
            className="story-image"
          />

          <div className="story-image-accent">
            <strong>S.</strong>
            <span>
              THE ART OF
              <br />
              DINING WELL
            </span>
          </div>
        </div>

        <div className="story-content">
          <p className="eyebrow">
            OUR PHILOSOPHY
          </p>

          <h2 className="serif">
            Crafted with care.
            <br />
            <em>Served with soul.</em>
          </h2>

          <p>
            At Savoria, we take pleasure in the things that
            matter: thoughtfully prepared dishes, inviting
            spaces, and genuine hospitality.
          </p>

          <p>
            Whether you're joining us for a special occasion
            or simply sharing a meal with someone you love,
            our ambition is simple: make every visit feel
            a little extraordinary.
          </p>

          <Link href="/menu" className="text-link">
            Explore Our Menu
            <ArrowUpRight size={18} />
          </Link>
        </div>
      </section>

      {/* EXPERIENCES */}
      <section className="experiences" id="experience">
        <div className="section-head">
          <div>
            <p className="eyebrow">
              THE DETAILS MAKE THE DIFFERENCE
            </p>

            <h2 className="serif">
              An experience
              <br />
              <em>to remember.</em>
            </h2>
          </div>

          <p>
            Every detail is considered to create a dining
            experience worth coming back for.
          </p>
        </div>

        <div className="experience-grid">
          {experiences.map((item) => {
            const Icon = item.icon;

            return (
              <article className="experience-card" key={item.number}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                  }}
                >
                  <span className="experience-number">
                    {item.number} / 03
                  </span>

                  <Icon
                    size={24}
                    strokeWidth={1.3}
                    color="#C58B6F"
                  />
                </div>

                <h3 className="serif">
                  {item.title}
                </h3>

                <p>{item.description}</p>
              </article>
            );
          })}
        </div>
      </section>

      {/* EDITORIAL IMAGES */}
      <section className="gallery" aria-label="Dining inspiration">
        <div
          className="gallery-image gallery-one"
          role="img"
          aria-label="Beautifully prepared food"
        />

        <div
          className="gallery-image gallery-two"
          role="img"
          aria-label="Warm dining atmosphere"
        />
      </section>

      {/* CALL TO ACTION */}
      <section className="cta">
        <p className="eyebrow">
          THE SAVORIA EXPERIENCE
        </p>

        <h2 className="serif">
          Come hungry.
          <br />
          Leave with <em>memories.</em>
        </h2>

        <p>
          Discover dishes made with care, thoughtful flavours,
          and memorable dining experiences. Explore our menu
          and find your next favourite.
        </p>

        <Link href="/menu" className="button button-copper">
          View Our Menu
          <ArrowRight size={18} />
        </Link>
      </section>

      {/* FOOTER */}
      <footer className="footer">
        <div className="footer-top">
          <div className="footer-brand">
            <Link href="/" className="logo">
              Savoria<span>.</span>
            </Link>

            <p>
              A celebration of beautiful food,
              warm hospitality, and the joy of
              sharing moments together.
            </p>
          </div>

          <div>
            <h3>Explore</h3>

            <div className="footer-links">
              <Link href="/menu">Our Menu</Link>
              <Link href="#story">Our Story</Link>
              <Link href="#experience">The Experience</Link>
              <Link href="/register">Create Account</Link>
              <Link href="/login">Customer Sign In</Link>
              <Link href="/admin/login">Staff Login</Link>
            </div>
          </div>

          <div>
            <h3>Stay Connected</h3>

            <div className="footer-links">
              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <UtensilsCrossed size={16} />
                Savoria Dining
              </span>

              <span
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                }}
              >
                <MapPin size={16} />
                Restaurant Experience
              </span>
            </div>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            © {new Date().getFullYear()} Savoria.
            All rights reserved.
          </span>

          <span>
            MADE FOR BEAUTIFUL MOMENTS
          </span>
        </div>
      </footer>
    </div>
  );
}