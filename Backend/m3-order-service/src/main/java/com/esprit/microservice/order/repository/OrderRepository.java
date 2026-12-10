package com.esprit.microservice.order.repository;

import com.esprit.microservice.order.entity.Order;
import com.esprit.microservice.order.enums.OrderStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface OrderRepository extends JpaRepository<Order, Long> {

    boolean existsBySourceAndExternalId(String source, String externalId);

    // File d'appels : la plus ancienne commande a appeler et pas encore prise par un agent.
    // PESSIMISTIC_WRITE = "SELECT ... FOR UPDATE" : MySQL verrouille la ligne, donc deux agents
    // ne peuvent pas prendre la meme commande en meme temps.
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Order> findFirstByStatusInAndAssignedAgentIdIsNullOrderByCreatedAtAsc(Collection<OrderStatus> statuses);

    // Liste avec filtres facultatifs (null = pas de filtre)
    @Query("select o from Order o "
            + "where (:status is null or o.status = :status) "
            + "and (:merchantId is null or o.merchantId = :merchantId) "
            + "order by o.createdAt desc")
    List<Order> search(@Param("status") OrderStatus status, @Param("merchantId") String merchantId);
}
