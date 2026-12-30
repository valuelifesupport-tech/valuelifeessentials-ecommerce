import React, { useState } from 'react';
import { ShoppingBag, User, Heart, Menu, X, Search } from 'lucide-react';
import AnnouncementBar from './header/AnnouncementBar';
import SearchForm from './header/SearchForm';
import NavMegaMenu from './header/NavMegaMenu';
import MobileNavMenu from './header/MobileNavMenu';
import { handleSpaNavigation } from '../../utils/navLink';

export default function Header({ 
  currency, 
  setCurrency, 
  currencySymbol, 
  cartCount = 0, 
  wishlistCount = 0, 
  onOpenCart, 
  onOpenWishlist, 
  currentUser, 
  onOpenAuth, 
  categories = [], 
  collections = [], 
  products = [],
  onSelectCategory, 
  onSelectCollection, 
  onSelectAllProducts, 
  onSelectOffers,
  onSelectBestSellers,
  onSelectNewArrivals,
  navigateTo, 
  searchQuery = '', 
  setSearchQuery, 
  onSearchSubmit, 
  onGoHome, 
  onOpenPage, 
  settings = { enable_multi_currency: 0 }, 
  sectionsConfig, 
  showToast 
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleSearch = (e) => {
    e.preventDefault();
    if (onSearchSubmit) onSearchSubmit(searchQuery);
  };

  return (
    <header className="sticky top-0 z-50 bg-white shadow-sm border-b border-gray-150" data-reticle-target="main-header">
      {/* 1. TOP ANNOUNCEMENT / INFO BAR */}
      <AnnouncementBar
        sectionsConfig={sectionsConfig}
        settings={settings}
        currency={currency}
        setCurrency={setCurrency}
        showToast={showToast}
      />

      {/* 2. MAIN HEADER BAR (LOGO, SEARCH & USER ACTIONS) */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-4 relative z-50">
        {/* Left: Mobile Menu Toggle & Brand Logo */}
        <div className="flex items-center gap-3">
          <button 
            type="button"
            className="md:hidden p-1.5 text-gray-700 hover:bg-gray-100 rounded-lg cursor-pointer" 
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            data-reticle-target="mobile-menu-toggle-btn"
          >
            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          <a 
            href="/" 
            onClick={(e) => handleSpaNavigation(e, onGoHome)} 
            className="flex items-center gap-2 group"
            data-reticle-target="header-logo-link"
          >
            <img 
              src="/valuelife_logo.png" 
              alt="ValueLife Essentials" 
              className="h-9 sm:h-10 w-auto object-contain shrink-0 group-hover:scale-105 transition-transform" 
              onError={(e) => { e.currentTarget.style.display = 'none'; }}
            />
            <div>
              <div className="flex items-center gap-1 leading-none">
                <span className="font-bold text-lg sm:text-2xl tracking-wide text-[#164e3f] font-handel uppercase inline-flex items-center">
                  VALUE<span className="text-[#2d6a4f]">LIFE</span><sup className="text-[9px] sm:text-[10px] font-sans font-bold ml-0.5 text-emerald-700">®</sup>
                </span>
              </div>
              <span className="text-[10px] text-emerald-800/80 font-semibold tracking-wider block mt-0.5 font-sans">
                Better Choices, Better Life.
              </span>
            </div>
          </a>
        </div>

        {/* Center: Animated / Interactive Search Bar */}
        <SearchForm
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onSearchSubmit={onSearchSubmit}
          products={products}
          categories={categories}
          navigateTo={navigateTo}
          currencySymbol={currencySymbol}
        />

        {/* Right: User Account, Wishlist & Cart Actions */}
        <div className="flex items-center gap-2.5 sm:gap-3.5 flex-shrink-0">
          {/* Account Button */}
          <button 
            type="button"
            onClick={onOpenAuth}
            className="flex items-center gap-1.5 text-xs font-semibold text-gray-700 hover:text-[#164e3f] transition-all cursor-pointer p-2 sm:px-3 sm:py-2 rounded-full border border-gray-200 hover:bg-gray-50 shadow-xs"
            title={currentUser ? `Logged in as ${currentUser.name}` : "Sign In / Register"}
            data-reticle-target="header-user-btn"
          >
            {currentUser ? (
              <span className="w-5 h-5 rounded-full bg-[#164e3f] text-white text-[10px] font-black flex items-center justify-center font-mono">
                {currentUser.name ? currentUser.name.charAt(0).toUpperCase() : 'U'}
              </span>
            ) : (
              <User size={16} className="text-gray-600" />
            )}
            <span className="hidden md:inline font-bold">Account</span>
          </button>

          {/* Wishlist Button */}
          <button 
            type="button"
            onClick={onOpenWishlist}
            className="relative p-2 sm:p-2.5 rounded-full hover:bg-gray-100 text-gray-700 transition-colors flex items-center justify-center border border-gray-200 cursor-pointer"
            title="Wishlist"
            data-reticle-target="header-wishlist-btn"
          >
            <Heart size={18} />
            {wishlistCount > 0 && (
              <span className="absolute -top-1 -right-1 bg-amber-500 text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center border border-white shadow-xs">
                {wishlistCount}
              </span>
            )}
          </button>

          {/* Cart Button */}
          <button 
            type="button"
            onClick={onOpenCart}
            className="flex items-center gap-2 bg-[#164e3f] hover:bg-[#0f382c] text-white px-4 py-2 rounded-full transition-all shadow-md font-bold text-xs cursor-pointer group"
            data-reticle-target="header-cart-btn"
          >
            <div className="relative">
              <ShoppingBag size={18} />
              {cartCount > 0 && (
                <span className="absolute -top-2.5 -right-2.5 bg-amber-400 text-gray-950 font-black text-[11px] min-w-[20px] h-[20px] px-1 rounded-full flex items-center justify-center shadow-md ring-2 ring-[#164e3f] animate-pulse">
                  {cartCount}
                </span>
              )}
            </div>
            <span className="font-extrabold">Cart</span>
            {cartCount > 0 && (
              <span className="bg-emerald-800 text-amber-300 text-[11px] font-black px-1.5 py-0.5 rounded-full">
                {cartCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* 3. DEDICATED MEGA MENU NAVIGATION BAR (EXACT REFERENCE TO USER DESIGN) */}
      <NavMegaMenu
        categories={categories}
        collections={collections}
        onGoHome={onGoHome}
        onSelectCategory={onSelectCategory}
        onSelectCollection={onSelectCollection}
        onSelectAllProducts={onSelectAllProducts}
        onSelectOffers={onSelectOffers}
        onSelectBestSellers={onSelectBestSellers}
        onSelectNewArrivals={onSelectNewArrivals}
        navigateTo={navigateTo}
        onOpenPage={onOpenPage}
      />

      {/* 4. MOBILE SEARCH BAR FOR SMALL VIEWPORTS */}
      <div className="md:hidden px-4 pb-2.5 pt-1 relative z-50">
        <SearchForm
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          onSearchSubmit={onSearchSubmit}
          products={products}
          categories={categories}
          navigateTo={navigateTo}
          currencySymbol={currencySymbol}
          isMobile={true}
        />
      </div>

      {/* 5. MOBILE DRAWER NAVIGATION MENU */}
      <MobileNavMenu
        isOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
        onGoHome={onGoHome}
        onSelectAllProducts={onSelectAllProducts}
        collections={collections}
        categories={categories}
        onSelectCollection={onSelectCollection}
        onSelectCategory={onSelectCategory}
        navigateTo={navigateTo}
        onOpenPage={onOpenPage}
      />
    </header>
  );
}
