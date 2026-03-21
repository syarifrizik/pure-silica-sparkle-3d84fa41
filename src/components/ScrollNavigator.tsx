import { useState, useEffect, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { ArrowUp, ArrowDown } from "lucide-react";
import { cn } from "@/lib/utils";

interface ScrollNavigatorProps {
  className?: string;
}

// Scroll cycle: top -> table2 -> bottom -> table2 -> top
type ScrollTarget = 'top' | 'table2' | 'bottom';

export function ScrollNavigator({ className }: ScrollNavigatorProps) {
  const [isVisible, setIsVisible] = useState(false);
  const [hasTable2, setHasTable2] = useState(false);
  const [currentTarget, setCurrentTarget] = useState<ScrollTarget>('table2');
  const [isGoingDown, setIsGoingDown] = useState(true);

  const getTable2Element = useCallback(() => {
    return document.getElementById("equipment-table-2");
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const windowHeight = window.innerHeight;
      const docHeight = document.documentElement.scrollHeight;
      
      // Show button after scrolling 200px or if page is long
      setIsVisible(scrollTop > 200 || docHeight > windowHeight + 400);
      
      // Check if table 2 exists
      const table2 = getTable2Element();
      setHasTable2(!!table2);
      
      // Determine current position and direction
      const atBottom = scrollTop + windowHeight >= docHeight - 100;
      const atTop = scrollTop < 200;
      
      if (table2) {
        const table2Top = table2.getBoundingClientRect().top + window.scrollY;
        const atTable2 = Math.abs(scrollTop - table2Top + windowHeight / 2) < 150;
        
        if (atTop) {
          // At top - next is table2, going down
          setCurrentTarget('table2');
          setIsGoingDown(true);
        } else if (atBottom) {
          // At bottom - next is table2, going up
          setCurrentTarget('table2');
          setIsGoingDown(false);
        } else if (atTable2) {
          // At table2 - determine next based on direction
          // If we were going down, next is bottom
          // If we were going up, next is top
          if (isGoingDown) {
            setCurrentTarget('bottom');
          } else {
            setCurrentTarget('top');
          }
        }
      } else {
        // No table 2 - simple top/bottom toggle
        if (atTop) {
          setCurrentTarget('bottom');
          setIsGoingDown(true);
        } else if (atBottom) {
          setCurrentTarget('top');
          setIsGoingDown(false);
        }
      }
    };

    window.addEventListener("scroll", handleScroll);
    handleScroll();
    
    return () => window.removeEventListener("scroll", handleScroll);
  }, [getTable2Element, isGoingDown]);

  const handleClick = () => {
    const table2 = getTable2Element();
    
    // Force instant scroll by temporarily overriding any CSS scroll-behavior
    const html = document.documentElement;
    const originalBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    
    if (currentTarget === 'table2' && table2) {
      // Scroll instantly to table 2 - position it near top of viewport
      const table2Top = table2.getBoundingClientRect().top + window.scrollY;
      const scrollPosition = table2Top - 100; // 100px from top for visibility
      window.scrollTo(0, scrollPosition);
      
      // Update next target based on direction
      if (isGoingDown) {
        setCurrentTarget('bottom');
      } else {
        setCurrentTarget('top');
      }
    } else if (currentTarget === 'bottom') {
      // Scroll instantly to bottom
      window.scrollTo(0, document.documentElement.scrollHeight);
      setIsGoingDown(false);
      setCurrentTarget(hasTable2 ? 'table2' : 'top');
    } else if (currentTarget === 'top') {
      // Scroll instantly to top
      window.scrollTo(0, 0);
      setIsGoingDown(true);
      setCurrentTarget(hasTable2 ? 'table2' : 'bottom');
    }
    
    // Restore original behavior after scroll completes
    requestAnimationFrame(() => {
      html.style.scrollBehavior = originalBehavior;
    });
  };

  if (!isVisible) return null;

  // Determine arrow direction and tooltip
  const showUpArrow = currentTarget === 'top' || (currentTarget === 'table2' && !isGoingDown);
  
  const getTooltip = () => {
    if (currentTarget === 'table2') {
      return "Ke Tabel BBM dan lainnya";
    } else if (currentTarget === 'bottom') {
      return "Ke bawah (Simpan)";
    } else {
      return "Ke atas";
    }
  };

  return (
    <Button
      type="button"
      onClick={handleClick}
      className={cn(
        "fixed bottom-6 right-6 rounded-full shadow-lg z-50 h-12 w-12",
        "bg-primary hover:bg-primary/90 text-primary-foreground",
        "transition-all duration-300",
        className
      )}
      size="icon"
      title={getTooltip()}
    >
      {showUpArrow ? (
        <ArrowUp className="h-5 w-5" />
      ) : (
        <ArrowDown className="h-5 w-5" />
      )}
    </Button>
  );
}
